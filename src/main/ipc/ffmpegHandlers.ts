import { app, ipcMain, BrowserWindow, dialog } from 'electron'
import type { ChildProcess } from 'child_process'
import { promises as fs, rmSync } from 'fs'
import { basename, dirname, join } from 'path'
import { tmpdir } from 'os'
import { spawnFfmpeg } from '../ffmpeg'
import { parseFile } from 'music-metadata'
import { audibleTracks } from '../../shared/mixGain'
import { buildMixFilter, MIX_OUTPUT } from '../exportFilter'
import type { FilterClip } from '../exportFilter'

let activeExport: { proc: ChildProcess; partialPath: string; cancelled: boolean } | null = null

const CLIP_NUMERIC_FIELDS = [
  'startTime', 'duration', 'trimStart', 'trimEnd', 'fadeIn', 'fadeOut',
  'fadeInCurve', 'fadeOutCurve', 'crossfadeIn', 'crossfadeOut', 'volume',
] as const

// Clip fields are interpolated into ffmpeg's -filter_complex string. Coerce
// them to finite numbers so a crafted .limina file can't inject extra filters
// (e.g. `amovie=` to read arbitrary files into the export).
function sanitizeClip(clip: ClipExport): ClipExport {
  const out = { ...clip }
  for (const k of CLIP_NUMERIC_FIELDS) {
    const v = Number(clip[k] ?? 0)
    if (!Number.isFinite(v)) throw new Error(`Clip "${basename(String(clip.filePath))}" has an invalid ${k}.`)
    out[k] = v
  }
  out.automation = (Array.isArray(clip.automation) ? clip.automation : []).map((p) => {
    const point = { time: Number(p.time), value: Number(p.value) }
    if (!Number.isFinite(point.time) || !Number.isFinite(point.value)) {
      throw new Error(`Clip "${basename(String(clip.filePath))}" has invalid volume automation.`)
    }
    return point
  })
  return out
}

// Turn ffmpeg's stderr into something a facilitator can act on; the raw output
// still goes to the console for debugging.
function friendlyExportError(stderr: string): string {
  if (/No space left on device/i.test(stderr)) return 'Export failed: the destination disk is full.'
  if (/Permission denied|Operation not permitted/i.test(stderr)) return "Export failed: Limina doesn't have permission to write to that location. Choose another folder."
  if (/Invalid data found|could not find codec|moov atom not found/i.test(stderr)) return 'Export failed: one of the audio files is damaged or not fully downloaded.'
  return 'Export failed while rendering the mix. Try again, or check that every clip plays.'
}

interface ClipExport extends FilterClip {
  id: string
  trackId: string
  filePath: string
}

interface TrackExport {
  id: string
  volume: number
  muted: boolean
  solo: boolean
}

interface ExportChapter {
  title: string
  start: number // seconds
  end: number   // seconds
}

interface ExportConfig {
  clips: ClipExport[]
  tracks: TrackExport[]
  outputPath: string
  format: 'wav' | 'mp3'
  sampleRate: 44100 | 48000
  bitrate?: 128 | 192 | 320
  /** Embedded as ID3 chapters (MP3) and/or written to a .cue sheet. */
  chapters?: ExportChapter[]
  writeCueSheet?: boolean
}

function sanitizeChapters(chapters: ExportChapter[] | undefined, total: number): ExportChapter[] {
  return (chapters ?? [])
    .map((c) => ({
      title: String(c.title ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200) || 'Untitled',
      start: Math.max(0, Math.min(total, Number(c.start))),
      end: Math.max(0, Math.min(total, Number(c.end))),
    }))
    .filter((c) => Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start)
    .sort((a, b) => a.start - b.start)
}

// FFMETADATA1 chapter file for ffmpeg (-map_chapters). Values escape = ; # \ and newlines.
function ffmetadata(chapters: ExportChapter[]): string {
  const esc = (s: string): string => s.replace(/([=;#\\\n])/g, '\\$1')
  return [
    ';FFMETADATA1',
    ...chapters.flatMap((c) => [
      '[CHAPTER]',
      'TIMEBASE=1/1000',
      `START=${Math.round(c.start * 1000)}`,
      `END=${Math.round(c.end * 1000)}`,
      `title=${esc(c.title)}`,
    ]),
    '',
  ].join('\n')
}

// Standard CD-style cue sheet (INDEX times are mm:ss:ff at 75 frames/s).
function cueSheet(chapters: ExportChapter[], audioFile: string, format: 'wav' | 'mp3'): string {
  const q = (s: string): string => s.replace(/"/g, "'")
  const ts = (sec: number): string => {
    const frames = Math.round(sec * 75)
    const m = Math.floor(frames / (75 * 60))
    const s = Math.floor((frames / 75) % 60)
    const f = frames % 75
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`
  }
  const lines = [
    `TITLE "${q(basename(audioFile).replace(/\.[^.]+$/, ''))}"`,
    `FILE "${q(basename(audioFile))}" ${format === 'mp3' ? 'MP3' : 'WAVE'}`,
  ]
  chapters.forEach((c, i) => {
    lines.push(`  TRACK ${String(i + 1).padStart(2, '0')} AUDIO`)
    lines.push(`    TITLE "${q(c.title)}"`)
    lines.push(`    INDEX 01 ${ts(c.start)}`)
  })
  return lines.join('\r\n') + '\r\n'
}

export function registerFfmpegHandlers(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle('dialog:showSaveAudio', async (_, format: 'wav' | 'mp3'): Promise<string | null> => {
    const win = getMainWindow()
    const result = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Mix',
      defaultPath: `mix.${format}`,
      filters: [
        format === 'wav'
          ? { name: 'WAV Audio', extensions: ['wav'] }
          : { name: 'MP3 Audio', extensions: ['mp3'] },
      ],
    })
    return result.canceled ? null : result.filePath
  })

  ipcMain.handle('export:cancel', () => {
    if (!activeExport) return
    activeExport.cancelled = true
    activeExport.proc.kill('SIGKILL')
  })

  ipcMain.handle('export:mix', async (_, config: ExportConfig): Promise<string> => {
    const win = getMainWindow()

    config = { ...config, clips: config.clips.map(sanitizeClip) }

    // Verify all files exist
    for (const clip of config.clips) {
      try { await fs.access(clip.filePath) } catch {
        throw new Error(`Can't find "${basename(clip.filePath)}". Relink it (right-click the clip → Locate…) and export again.`)
      }
    }

    const audible = new Map(audibleTracks(config.tracks).map((t) => [t.id, t]))
    const included = config.clips.filter((clip) => audible.has(clip.trackId))

    if (included.length === 0) throw new Error('No clips to export (all tracks muted?)')

    const totalDuration = Math.max(
      ...included.map((c) => c.startTime + (c.duration - c.trimStart - c.trimEnd))
    )

    const chapters = sanitizeChapters(config.chapters, totalDuration)

    // Render next to the destination and move into place only when finished, so a
    // failed or cancelled export never leaves half a file or loses an older one.
    const partialPath = join(dirname(config.outputPath), `.limina-export-${Date.now()}.${config.format}`)
    const workDir = await fs.mkdtemp(join(tmpdir(), 'limina-export-'))
    try {
      const filterPath = join(workDir, 'filter.txt')
      const monoFiles = await findMonoFiles(included.map((c) => c.filePath))
      await fs.writeFile(filterPath, buildMixFilter(included.map((clip) => ({
        clip,
        trackVolume: audible.get(clip.trackId)?.volume ?? 1,
        mono: monoFiles.has(clip.filePath),
      }))), 'utf-8')

      let metadataPath: string | undefined
      if (config.format === 'mp3' && chapters.length > 0) {
        metadataPath = join(workDir, 'chapters.txt')
        await fs.writeFile(metadataPath, ffmetadata(chapters), 'utf-8')
      }

      const args = buildFfmpegArgs({
        config, clips: included, totalDuration, filterPath, metadataPath, outputPath: partialPath,
      })
      await runExport(args, partialPath, totalDuration, (pct) => win?.webContents.send('export:progress', pct))
      await fs.rename(partialPath, config.outputPath).catch((e) => { throw new Error(friendlyExportError(String(e))) })
    } catch (e) {
      await fs.rm(partialPath, { force: true }).catch(() => {})
      throw e
    } finally {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => {})
    }

    win?.webContents.send('export:progress', 1)
    if (config.writeCueSheet && chapters.length > 0) {
      const cuePath = config.outputPath.replace(/\.[^.\\/]+$/, '') + '.cue'
      await fs.writeFile(cuePath, cueSheet(chapters, config.outputPath, config.format), 'utf-8')
        .catch((e) => console.error('[export] cue sheet failed', e))
    }
    return config.outputPath
  })

  // Quitting mid-export: ffmpeg would outlive the app and leave its partial file.
  app.on('will-quit', () => {
    if (!activeExport) return
    activeExport.proc.kill('SIGKILL')
    rmSync(activeExport.partialPath, { force: true })
  })
}

/** Which of these files have a single channel. Unreadable ones count as stereo. */
async function findMonoFiles(paths: string[]): Promise<Set<string>> {
  const mono = new Set<string>()
  for (const path of new Set(paths)) {
    try {
      const { format } = await parseFile(path, { skipCovers: true, duration: false })
      if (format.numberOfChannels === 1) mono.add(path)
    } catch { /* ffmpeg reports the file properly if it can't be read */ }
  }
  return mono
}

/** Run ffmpeg to completion, reporting progress as 0–1. */
function runExport(
  args: string[],
  partialPath: string,
  totalDuration: number,
  onProgress: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawnFfmpeg(args)
    const job = { proc, partialPath, cancelled: false }
    activeExport = job
    let stderr = ''

    proc.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      stderr = (stderr + text).slice(-20_000)
      const m = text.match(/time=(\d+):(\d+):(\d+\.\d+)/)
      if (m && totalDuration > 0) {
        const secs = parseInt(m[1]) * 3600 + parseInt(m[2]) * 60 + parseFloat(m[3])
        onProgress(Math.min(1, secs / totalDuration))
      }
    })
    proc.on('error', (err) => {
      if (activeExport === job) activeExport = null
      reject(err)
    })
    proc.on('close', (code) => {
      if (activeExport === job) activeExport = null
      if (job.cancelled) { reject(new Error('EXPORT_CANCELLED')); return }
      if (code !== 0) {
        console.error(`[export] ffmpeg failed (code ${code}):\n${stderr.slice(-2000)}`)
        reject(new Error(friendlyExportError(stderr)))
        return
      }
      resolve()
    })
  })
}

function buildFfmpegArgs(opts: {
  config: ExportConfig
  clips: ClipExport[]
  totalDuration: number
  filterPath: string
  metadataPath?: string
  outputPath: string
}): string[] {
  const { config, clips, metadataPath } = opts
  const codecArgs = config.format === 'wav'
    ? ['-c:a', 'pcm_s24le']
    : ['-c:a', 'libmp3lame', '-b:a', `${config.bitrate ?? 320}k`]

  // Chapter metadata is one extra input after the clips; map only its chapters.
  const metaInput = metadataPath ? ['-f', 'ffmetadata', '-i', metadataPath] : []
  const metaMap = metadataPath
    ? ['-map_metadata', String(clips.length), '-map_chapters', String(clips.length), '-id3v2_version', '3']
    : []
  return [
    ...clips.flatMap((c) => ['-i', c.filePath]),
    ...metaInput,
    // A file, not an argument: volume automation can outgrow Windows' limit on
    // command length.
    '-filter_complex_script', opts.filterPath,
    '-map', `[${MIX_OUTPUT}]`,
    ...metaMap,
    '-ar', String(config.sampleRate),
    '-ac', '2',
    '-t', opts.totalDuration.toFixed(3),
    ...codecArgs,
    '-y',
    opts.outputPath,
  ]
}
