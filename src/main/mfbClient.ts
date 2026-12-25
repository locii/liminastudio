import { app, safeStorage } from 'electron'
import { request } from 'https'
import { join } from 'path'
import { promises as fs } from 'fs'
import type { MfbTrackDetail } from '../shared/types'

/** The Music for Breathwork API: sign-in token and requests. All calls go here. */

const BASE = 'https://musicforbreathwork.com/api'
/** Web root, for the browser authorize page. */
export const MFB_SITE = BASE.replace(/\/api$/, '')

/** Give up on a request that has gone quiet for this long. */
const TIMEOUT_MS = 60 * 1000

// ── Token ───────────────────────────────────────────────────────────────────

const tokenFile = (): string => join(app.getPath('userData'), 'auth.bin')

export async function saveToken(token: string): Promise<void> {
  await fs.writeFile(tokenFile(), safeStorage.encryptString(token))
}

export async function loadToken(): Promise<string | null> {
  try {
    return safeStorage.decryptString(await fs.readFile(tokenFile()))
  } catch {
    return null
  }
}

export async function clearToken(): Promise<void> {
  try { await fs.unlink(tokenFile()) } catch { /* already gone */ }
}

/** The saved token, or a NOT_AUTHENTICATED error if nobody is signed in. */
export async function requireToken(): Promise<string> {
  const token = await loadToken()
  if (!token) throw new MfbError('NOT_AUTHENTICATED', 401)
  return token
}

// ── Requests ────────────────────────────────────────────────────────────────

export class MfbError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfterS?: number) {
    super(message)
  }
}

interface RequestOptions {
  token?: string | null
  body?: unknown
  /** The service limits requests per user, so a burst of background reads can
   *  starve an interactive one. After a 429, wait as long as it asks (up to
   *  this) and try once more. 0 to fail straight away. */
  retryWaitMs?: number
}

type Method = 'GET' | 'POST' | 'DELETE'

/** Paths start after /api, e.g. `/tracks/12`. */
export async function mfbRequest<T>(method: Method, path: string, opts: RequestOptions = {}): Promise<T> {
  const { retryWaitMs = 20_000 } = opts
  try {
    return await send<T>(method, path, opts)
  } catch (err) {
    if (!(err instanceof MfbError) || err.status !== 429 || retryWaitMs === 0) throw err
    const waitMs = Math.min((err.retryAfterS || 2) * 1000, retryWaitMs)
    console.warn(`[mfb] 429 — retrying in ${waitMs}ms`)
    await new Promise((r) => setTimeout(r, waitMs))
    return send<T>(method, path, opts)
  }
}

/** One track's details. Fails with PRO_REQUIRED if this account can't open it. */
export async function mfbTrack(id: number, token: string | null, retryWaitMs?: number): Promise<MfbTrackDetail> {
  try {
    return await mfbRequest<MfbTrackDetail>('GET', `/tracks/${id}`, { token, retryWaitMs })
  } catch (err) {
    // Free accounts can open only the tracks in their own playlists and ones they added.
    if (err instanceof MfbError && err.status === 403) throw new MfbError('PRO_REQUIRED', 403)
    throw err
  }
}

function send<T>(method: Method, path: string, { token, body }: RequestOptions): Promise<T> {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body), 'utf-8')
    const headers: Record<string, string> = { Accept: 'application/json', 'User-Agent': 'LiminaLibrary/1.0' }
    if (token) headers['Authorization'] = `Bearer ${token}`
    if (payload) {
      headers['Content-Type'] = 'application/json'
      headers['Content-Length'] = String(payload.byteLength)
    }
    const req = request(`${BASE}${path}`, { method, headers }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (c: Buffer) => chunks.push(c))
      res.on('error', reject)
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf-8')
        const status = res.statusCode ?? 0
        if (status >= 400) {
          reject(new MfbError(errorMessage(status, raw, !!token), status, Number(res.headers['retry-after']) || undefined))
          return
        }
        try { resolve((raw ? JSON.parse(raw) : {}) as T) } catch (e) { reject(new Error(`JSON parse error: ${e}`)) }
      })
    })
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error('timeout')))
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

function errorMessage(status: number, raw: string, signedIn: boolean): string {
  // With a token, a 401 means the sign-in has expired. Without one it's a failed
  // sign-in attempt, and the service's own wording says why.
  if (signedIn) return status === 401 ? 'NOT_AUTHENTICATED' : `HTTP ${status}: ${raw.slice(0, 300)}`
  try {
    const { message } = JSON.parse(raw) as { message?: unknown }
    if (typeof message === 'string' && message) return message
  } catch { /* not JSON */ }
  return `HTTP ${status}`
}
