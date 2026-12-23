import { app } from 'electron'
import { promises as fs } from 'fs'
import { createHash } from 'crypto'
import { join } from 'path'
import { measureDuration } from './ffmpeg'

// Decoding a 3-hour set's worth of audio for waveforms, lengths and fades took
// a long time on every session open. Results are cached on disk keyed by path +
// size + mtime (so an edited/replaced file is measured again), identical
// in-flight requests share one ffmpeg run, and at most FFMPEG_CONCURRENCY
// decodes run at once so a session open doesn't starve the audio server and IPC.

const FFMPEG_CONCURRENCY = 3
const CACHE_MAX_FILES = 2000

let running = 0
const waiting: (() => void)[] = []

async function withDecodeSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= FFMPEG_CONCURRENCY) await new Promise<void>((r) => waiting.push(r))
  running++
  try { return await fn() } finally {
    running--
    waiting.shift()?.()
  }
}

const inFlight = new Map<string, Promise<unknown>>()

function cacheDir(): string {
  return join(app.getPath('userData'), 'peak-cache')
}

async function cacheKey(filePath: string, kind: string): Promise<string | null> {
  try {
    const st = await fs.stat(filePath)
    // Zero-byte files are cloud placeholders (e.g. Dropbox online-only) —
    // never cache their empty result.
    if (st.size === 0) return null
    return createHash('sha1').update(`${filePath}\0${st.size}\0${st.mtimeMs}\0${kind}`).digest('hex')
  } catch {
    return null
  }
}

/** Return the stored result of `compute` for this file, or run it (queued) and
 *  store it. `kind` names the measurement, including any parameters. */
export async function cached<T>(
  filePath: string,
  kind: string,
  encode: (v: T) => Buffer,
  decode: (b: Buffer) => T,
  compute: () => Promise<T>,
  shouldCache: (v: T) => boolean = () => true,
): Promise<T> {
  const key = await cacheKey(filePath, kind)
  if (!key) return withDecodeSlot(compute)
  const existing = inFlight.get(key) as Promise<T> | undefined
  if (existing) return existing
  const p = (async (): Promise<T> => {
    const file = join(cacheDir(), key)
    try { return decode(await fs.readFile(file)) } catch { /* miss */ }
    const value = await withDecodeSlot(compute)
    if (shouldCache(value)) {
      fs.mkdir(cacheDir(), { recursive: true })
        .then(() => fs.writeFile(file, encode(value)))
        .catch(() => {})
    }
    return value
  })()
  inFlight.set(key, p)
  try { return await p } finally { inFlight.delete(key) }
}

/** `cached` for results stored as JSON. `valid` is checked before storing and
 *  after reading back, so a damaged entry is measured again. */
export function cachedJson<T>(
  filePath: string, kind: string, compute: () => Promise<T>, valid: (v: T) => boolean = () => true,
): Promise<T> {
  return cached(
    filePath, kind,
    (v) => Buffer.from(JSON.stringify(v)),
    (b) => {
      const v = JSON.parse(b.toString()) as T
      if (!valid(v)) throw new Error('corrupt cache entry')
      return v
    },
    compute, valid,
  )
}

/** True length of a file in seconds, or 0 if it can't be decoded. */
export function fileDuration(filePath: string): Promise<number> {
  return cachedJson(filePath, 'duration', () => measureDuration(filePath), (d) => d > 0)
}

/** Keep the cache bounded: drop the least-recently-written entries. */
export async function pruneCache(): Promise<void> {
  const dir = cacheDir()
  const names = await fs.readdir(dir).catch(() => [] as string[])
  if (names.length <= CACHE_MAX_FILES) return
  const entries = await Promise.all(names.map(async (n) => {
    const st = await fs.stat(join(dir, n)).catch(() => null)
    return { n, t: st?.mtimeMs ?? 0 }
  }))
  entries.sort((a, b) => a.t - b.t)
  for (const { n } of entries.slice(0, entries.length - CACHE_MAX_FILES)) {
    await fs.unlink(join(dir, n)).catch(() => {})
  }
}
