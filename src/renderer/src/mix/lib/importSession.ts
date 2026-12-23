import { useSessionStore } from '../store/sessionStore'
import { useToastStore } from '../store/toastStore'
import { autoGainFor } from '../utils/autoGain'
import { parseAudacitySession } from '../utils/importers/audacityImporter'
import { parseSesxSession } from '../utils/importers/sesxImporter'
import { loadWaveform } from './waveforms'

const toast = useToastStore.getState().add

/** Open a session made in Audition or Audacity as a new mix. */
export async function importSession(
  file: { content: string; filePath: string; ext: string },
  collectFolder: string | null,
  onProgress: (pct: number) => void,
): Promise<void> {
  onProgress(5)

  let parsed: ReturnType<typeof parseSesxSession>
  if (file.ext === 'sesx') {
    parsed = parseSesxSession(file.content)
  } else if (file.ext === 'aup') {
    parsed = parseAudacitySession(file.content)
  } else {
    throw new Error(`Unsupported file type: .${file.ext}`)
  }

  let { tracks, clips } = parsed
  const { warnings } = parsed

  if (tracks.length === 0) throw new Error('No tracks found in session file')
  onProgress(15)

  // Optionally copy audio files and remap paths
  if (collectFolder) {
    const srcPaths = [...new Set(clips.map((c) => c.filePath))]
    const mapping = await window.electronAPI.copyFiles(srcPaths, collectFolder)
    clips = clips.map((c) => ({
      ...c,
      filePath: mapping[c.filePath] ?? c.filePath,
    }))
  }
  onProgress(45)

  useSessionStore.getState().loadSnapshot({ tracks, clips }, { dirty: true })
  onProgress(50)

  // Load waveforms + auto gain in parallel per unique file
  const uniquePaths = [...new Set(clips.map((c) => c.filePath))]
  let done = 0
  await Promise.all(
    uniquePaths.map(async (filePath) => {
      const inFile = clips.filter((c) => c.filePath === filePath)
      const [volume] = await Promise.all([autoGainFor(filePath), loadWaveform(filePath, inFile[0].duration)])
      if (volume != null) inFile.forEach((c) => useSessionStore.getState().completeClip(c.id, { volume }))
      done++
      onProgress(50 + Math.round((done / uniquePaths.length) * 48))
    })
  )
  onProgress(100)

  warnings.forEach((w) => toast(w, 'error'))
  toast(
    `Imported ${tracks.length} track${tracks.length !== 1 ? 's' : ''}, ${clips.length} clip${clips.length !== 1 ? 's' : ''}`,
    'success'
  )
}
