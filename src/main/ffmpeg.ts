import { spawn } from 'child_process'
import type { ChildProcessWithoutNullStreams } from 'child_process'
import ffmpegPath from 'ffmpeg-static'

// The bundled binary can't run from inside the packaged archive, so
// electron-builder unpacks it alongside.
const FFMPEG = ffmpegPath ? (ffmpegPath as string).replace('app.asar', 'app.asar.unpacked') : null

/** Start ffmpeg. For the export and the audio server, which manage the process
 *  themselves; everything else should use the helpers below. */
export function spawnFfmpeg(args: string[]): ChildProcessWithoutNullStreams {
  if (!FFMPEG) throw new Error('ffmpeg binary not found')
  return spawn(FFMPEG, args)
}

export interface FfmpegResult {
  code: number | null
  /** The end of the log, where ffmpeg puts its errors and summaries. */
  stderr: string
}

/** Run ffmpeg to the end. Rejects only if it can't start: check `code` for errors. */
export function runFfmpeg(args: string[], onStdout?: (chunk: Buffer) => void): Promise<FfmpegResult> {
  return new Promise((resolve, reject) => {
    const proc = spawnFfmpeg(args)
    let stderr = ''
    // Always read both streams: ffmpeg stops when an unread pipe fills up.
    proc.stdout.on('data', (chunk: Buffer) => onStdout?.(chunk))
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
      if (stderr.length > 64_000) stderr = stderr.slice(-16_000)
    })
    proc.on('error', reject)
    proc.on('close', (code) => resolve({ code, stderr }))
  })
}

/** Decode a file to 16-bit mono, handing over the samples as they arrive. */
export function decodeMono(filePath: string, rate: number, onSamples: (samples: Int16Array) => void): Promise<FfmpegResult> {
  let odd: Buffer | null = null // half a sample left over from the last chunk
  return runFfmpeg(
    ['-v', 'error', '-i', filePath, '-map', '0:a:0', '-ac', '1', '-ar', String(rate), '-c:a', 'pcm_s16le', '-f', 's16le', 'pipe:1'],
    (chunk) => {
      const buf = odd ? Buffer.concat([odd, chunk]) : chunk
      const usable = buf.length - (buf.length % 2)
      odd = usable < buf.length ? buf.subarray(usable) : null
      if (usable === 0) return
      const aligned = buf.byteOffset % 2 === 0 ? buf : new Uint8Array(buf)
      onSamples(new Int16Array(aligned.buffer, aligned.byteOffset, usable / 2))
    },
  )
}

/** Decode a whole file into memory. Only for low rates: 8 kHz is ~1 MB a minute. */
export async function decodeMonoAll(filePath: string, rate: number): Promise<FfmpegResult & { samples: Int16Array }> {
  const parts: Int16Array[] = []
  let length = 0
  const result = await decodeMono(filePath, rate, (s) => { parts.push(s); length += s.length })
  const samples = new Int16Array(length)
  let at = 0
  for (const part of parts) { samples.set(part, at); at += part.length }
  return { ...result, samples }
}

/** True length in seconds, by decoding and counting samples: file headers can be
 *  wrong. 0 if the file can't be decoded. Prefer `fileDuration`, which is cached. */
export async function measureDuration(filePath: string): Promise<number> {
  const rate = 8000
  let samples = 0
  await decodeMono(filePath, rate, (s) => { samples += s.length }).catch(() => {})
  return samples / rate
}
