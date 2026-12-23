import { ipcMain, dialog } from 'electron'
import { promises as fs } from 'fs'
import { cached, cachedJson, pruneCache } from '../decodeCache'
import { decodeMono, runFfmpeg } from '../ffmpeg'

const encodePeaks = (v: number[]): Buffer => Buffer.from(new Float32Array(v).buffer)
const decodePeaks = (b: Buffer): number[] =>
  Array.from(new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4))

// Peaks are returned as a flat interleaved array of [min, max] pairs in
// normalized [-1, 1] range. Length = numPeaks * 2.
export function registerAudioHandlers(): void {
  pruneCache().catch(() => {})

  ipcMain.handle(
    'audio:getWaveformPeaks',
    async (_, filePath: string, numPeaks = 1000): Promise<number[]> => {
      return cached(
        filePath, `peaks:${numPeaks}`, encodePeaks, decodePeaks,
        () => extractPeaks(filePath, numPeaks),
        // All-zero = nothing decoded (cloud placeholder not yet downloaded) — retry next time.
        (peaks) => peaks.some((v) => v !== 0),
      )
    }
  )

  ipcMain.handle('audio:getPeakLevel', async (_, filePath: string): Promise<number> => {
    return cachedJson(filePath, 'peakLevel', () => getPeakLevel(filePath), Number.isFinite)
  })

  ipcMain.handle('audio:getLoudness', async (_, filePath: string): Promise<Loudness> => {
    return cachedJson(
      filePath, 'loudness', () => getLoudness(filePath),
      (v) => Number.isFinite(v.integratedLufs) && Number.isFinite(v.truePeakDb),
    )
  })

  ipcMain.handle(
    'audio:exportWaveformData',
    async (_, json: string, defaultName = 'waveform-data.json'): Promise<string | null> => {
      const result = await dialog.showSaveDialog({
        title: 'Export Waveform Data',
        defaultPath: defaultName,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      })
      if (result.canceled || !result.filePath) return null
      await fs.writeFile(result.filePath, json, 'utf-8')
      return result.filePath
    }
  )
}

const EXTRACT_SAMPLE_RATE = 48000
const INITIAL_SAMPLES_PER_BUCKET = 256

async function extractPeaks(filePath: string, numPeaks: number): Promise<number[]> {
  // Halving-streaming peak extractor: keeps memory bounded to ~2*numPeaks pairs
  // regardless of file length. When the bucket array grows past the target,
  // adjacent buckets are merged and samplesPerBucket doubles.
  let buckets: number[] = []
  let samplesPerBucket = INITIAL_SAMPLES_PER_BUCKET
  let curMin = 0
  let curMax = 0
  let curCount = 0

  const halveIfNeeded = (): void => {
    // buckets holds flat [min0, max0, min1, max1, ...]; pair count = length / 2.
    if (buckets.length < 2 * numPeaks * 2) return
    const merged: number[] = new Array(buckets.length / 2)
    for (let i = 0, j = 0; i < buckets.length; i += 4, j += 2) {
      merged[j] = Math.min(buckets[i], buckets[i + 2] ?? buckets[i])
      merged[j + 1] = Math.max(buckets[i + 1], buckets[i + 3] ?? buckets[i + 1])
    }
    buckets = merged
    samplesPerBucket *= 2
  }

  const flushBucket = (): void => {
    buckets.push(curMin, curMax)
    curMin = 0
    curMax = 0
    curCount = 0
    halveIfNeeded()
  }

  const { code, stderr } = await decodeMono(filePath, EXTRACT_SAMPLE_RATE, (samples) => {
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i] / 32768
      if (v < curMin) curMin = v
      if (v > curMax) curMax = v
      curCount++
      if (curCount >= samplesPerBucket) flushBucket()
    }
  })
  if (code !== 0 && buckets.length === 0 && curCount === 0) {
    throw new Error(`ffmpeg exited with code ${code} for ${filePath}: ${stderr.trim() || '(no stderr)'}`)
  }
  if (curCount > 0) flushBucket()

  const pairCount = buckets.length / 2
  const result = new Array<number>(numPeaks * 2).fill(0)
  if (pairCount === 0) {
    // File opened but decoded to no audio samples — typically a zero-byte or
    // cloud-placeholder file (e.g. Dropbox online-only). Surface it so the
    // renderer can distinguish "empty" from a real waveform of silence.
    console.warn(`[getWaveformPeaks] no audio decoded for ${filePath}${stderr.trim() ? ` — ${stderr.trim()}` : ''}`)
    return result
  }

  // Downsample (or upsample by repetition) to exactly numPeaks pairs.
  const step = pairCount / numPeaks
  for (let p = 0; p < numPeaks; p++) {
    const start = Math.floor(p * step)
    const end = Math.max(start + 1, Math.floor((p + 1) * step))
    let mn = 0
    let mx = 0
    for (let i = start; i < end && i < pairCount; i++) {
      const bmn = buckets[i * 2]
      const bmx = buckets[i * 2 + 1]
      if (bmn < mn) mn = bmn
      if (bmx > mx) mx = bmx
    }
    result[p * 2] = mn
    result[p * 2 + 1] = mx
  }
  return result
}

export interface Loudness {
  /** Integrated loudness (EBU R128 / ITU-R BS.1770), LUFS. */
  integratedLufs: number
  /** True peak, dBTP. */
  truePeakDb: number
}

// Perceived loudness via ffmpeg's ebur128 meter. Peak normalisation makes every
// track hit the same *peak*, but a dense track then sounds far louder than a
// sparse one; matching integrated loudness keeps a 3-hour set even.
async function getLoudness(filePath: string): Promise<Loudness> {
  const { stderr } = await runFfmpeg(['-hide_banner', '-nostats', '-i', filePath, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'])
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'))
  const i = summary.match(/I:\s*(-?[\d.]+|-inf)\s*LUFS/)
  const p = summary.match(/Peak:\s*(-?[\d.]+|-inf)\s*dBFS/)
  if (!i || !p) throw new Error('Could not parse loudness from ffmpeg output')
  const num = (s: string): number => (s === '-inf' ? -70 : parseFloat(s))
  return { integratedLufs: num(i[1]), truePeakDb: num(p[1]) }
}

// Returns the true peak amplitude (0–1 linear) using ffmpeg volumedetect.
async function getPeakLevel(filePath: string): Promise<number> {
  const { stderr } = await runFfmpeg(['-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'])
  // volumedetect writes: "max_volume: -6.0 dB"
  const match = stderr.match(/max_volume:\s*([-\d.]+)\s*dB/)
  if (!match) throw new Error('Could not parse peak level from ffmpeg output')
  return Math.pow(10, parseFloat(match[1]) / 20)
}
