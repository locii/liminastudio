import { ipcMain, shell } from 'electron'
import { createServer } from 'http'
import type { AddressInfo } from 'net'
import { randomBytes, createHash } from 'crypto'
import { MFB_SITE, clearToken, loadToken, mfbRequest, requireToken, saveToken } from '../mfbClient'

/** Fixed client id agreed with the musicforbreathwork.com desktop authorize flow. */
const OAUTH_CLIENT_ID = 'limina-desktop'

/** Give up waiting for the browser callback after this long. */
const OAUTH_TIMEOUT_MS = 3 * 60 * 1000

/** The browser sign-in currently waiting on its loopback callback, if any. */
let pendingOAuth: { authUrl: string; cancel: () => void } | null = null

/** RFC 4648 §5 base64url (no padding) — used for the PKCE verifier/challenge and state. */
function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Minimal HTML shown in the user's browser after the redirect lands on our loopback server. */
function callbackPage(ok: boolean): string {
  const title = ok ? 'You’re signed in' : 'Sign-in cancelled'
  const body = ok
    ? 'Limina Studio is now connected to your account. You can close this tab and return to the app.'
    : 'The sign-in was cancelled or failed. You can close this tab and try again from Limina Studio.'
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
<style>html{color-scheme:dark}body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;
background:#0f0f0f;color:#e5e5e5;font:15px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}
.card{max-width:340px;text-align:center;padding:0 24px}.mark{font-size:32px;color:#6366f1;margin-bottom:12px}
h1{font-size:17px;font-weight:600;margin:0 0 8px}p{color:#9ca3af;margin:0}</style></head>
<body><div class="card"><div class="mark">${ok ? '◎' : '×'}</div><h1>${title}</h1><p>${body}</p></div></body></html>`
}

export interface AuthUser {
  id: number
  name: string
  email: string
}

export function registerAuthHandlers(): void {
  ipcMain.handle('auth:login', async (_, email: string, password: string) => {
    const result = await mfbRequest<{ token: string; user: AuthUser }>('POST', '/auth/login', { body: { email, password } })
    await saveToken(result.token)
    return result.user
  })

  // Browser-delegated sign-in (Authorization Code + PKCE over loopback). The user
  // authorizes on musicforbreathwork.com in their real browser — the app never
  // sees their password. See DesktopAuthController on the server side.
  ipcMain.handle('auth:beginOAuth', async () => {
    // A retry supersedes any earlier attempt still waiting on its callback.
    pendingOAuth?.cancel()

    const verifier = base64url(randomBytes(32))
    const challenge = base64url(createHash('sha256').update(verifier).digest())
    const state = base64url(randomBytes(16))

    // Spin up a one-shot loopback server on a random free port, open the browser,
    // and wait for the redirect back to /callback.
    const { code, redirectUri } = await new Promise<{ code: string; redirectUri: string }>(
      (resolve, reject) => {
        let redirectUri = ''
        let settled = false
        // Every exit path (callback, timeout, cancel, error) goes through here so
        // the server is closed and pendingOAuth is cleared exactly once.
        const finish = (err: Error | null, value?: { code: string; redirectUri: string }): void => {
          if (settled) return
          settled = true
          clearTimeout(timeout)
          if (pendingOAuth === entry) pendingOAuth = null
          // Close after any in-flight response has been flushed so the page renders.
          setImmediate(() => server.close())
          if (err) reject(err)
          else if (value) resolve(value)
        }
        const entry = { authUrl: '', cancel: () => finish(new Error('cancelled')) }
        pendingOAuth = entry

        const server = createServer((req, res) => {
          const url = new URL(req.url ?? '/', 'http://127.0.0.1')
          if (url.pathname !== '/callback') {
            res.writeHead(404).end()
            return
          }
          const returnedState = url.searchParams.get('state')
          const errParam = url.searchParams.get('error')
          const code = url.searchParams.get('code')
          const ok = !errParam && !!code && returnedState === state

          res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(callbackPage(ok))

          if (errParam) return finish(new Error(errParam))
          if (returnedState !== state) return finish(new Error('state_mismatch'))
          if (!code) return finish(new Error('no_code'))
          finish(null, { code, redirectUri })
        })

        const timeout = setTimeout(() => finish(new Error('timeout')), OAUTH_TIMEOUT_MS)
        server.on('error', (err) => finish(err))

        server.listen(0, '127.0.0.1', () => {
          const port = (server.address() as AddressInfo).port
          redirectUri = `http://127.0.0.1:${port}/callback`
          const authUrl =
            `${MFB_SITE}/desktop/authorize?` +
            new URLSearchParams({
              client_id: OAUTH_CLIENT_ID,
              response_type: 'code',
              redirect_uri: redirectUri,
              code_challenge: challenge,
              code_challenge_method: 'S256',
              state,
              scope: 'limina',
            }).toString()
          entry.authUrl = authUrl
          shell.openExternal(authUrl).catch(() => finish(new Error('browser_failed')))
        })
      }
    )

    const result = await mfbRequest<{ token: string; expires_at: string; user: AuthUser }>(
      'POST', '/auth/token',
      { body: { code, code_verifier: verifier, redirect_uri: redirectUri, device_name: 'Limina Studio' } }
    )
    await saveToken(result.token)
    return result.user
  })

  // Abandon a browser sign-in that's still waiting (user closed the tab, browser
  // crashed, changed their mind). The pending auth:beginOAuth rejects with 'cancelled'.
  ipcMain.handle('auth:cancelOAuth', () => {
    pendingOAuth?.cancel()
  })

  // Re-open the authorize page for the waiting sign-in (e.g. its tab was closed).
  ipcMain.handle('auth:reopenOAuth', async () => {
    if (pendingOAuth?.authUrl) await shell.openExternal(pendingOAuth.authUrl)
  })

  ipcMain.handle('auth:logout', async () => {
    const token = await loadToken()
    if (token) {
      try { await mfbRequest('POST', '/auth/logout', { token, body: {}, retryWaitMs: 0 }) } catch { /* ignore if token already invalid */ }
    }
    await clearToken()
  })

  ipcMain.handle('auth:me', async () => {
    const token = await loadToken()
    if (!token) return null
    try {
      return await mfbRequest<AuthUser>('GET', '/auth/me', { token })
    } catch {
      return null
    }
  })

  ipcMain.handle('auth:getUserPlaylists', async () => {
    const token = await loadToken()
    if (!token) return []
    try {
      const res = await mfbRequest<unknown>('GET', '/user/playlists', { token })
      console.log('[auth:getUserPlaylists] raw response:', JSON.stringify(res).slice(0, 400))
      // Handle both bare array and object-wrapped { data: [...] } / { playlists: [...] }
      const arr: unknown[] = Array.isArray(res)
        ? res
        : Array.isArray((res as Record<string, unknown>)['data'])
          ? (res as Record<string, unknown>)['data'] as unknown[]
          : Array.isArray((res as Record<string, unknown>)['playlists'])
            ? (res as Record<string, unknown>)['playlists'] as unknown[]
            : []
      return arr.map((p) => {
        const pl = p as Record<string, unknown>
        return {
          id: pl['id'] as number,
          title: (pl['title'] ?? pl['name']) as string,
          trackIds: (pl['track_ids'] ?? pl['trackIds'] ?? []) as number[],
          image_url: (pl['image_url'] ?? pl['cover_image_url'] ?? pl['cover'] ?? pl['thumbnail_url'] ?? undefined) as string | undefined,
        }
      })
    } catch (err) {
      console.error('[auth:getUserPlaylists] error:', err)
      return []
    }
  })

  ipcMain.handle('auth:searchPlaylistTracks', async (_, query: string) => {
    const token = await loadToken()
    if (!token) return []
    try {
      const res = await mfbRequest<unknown>('GET', `/user/playlists/tracks/search?q=${encodeURIComponent(query)}`, { token })
      console.log('[auth:searchPlaylistTracks] raw response:', JSON.stringify(res).slice(0, 500))
      const arr: unknown[] = Array.isArray(res)
        ? res
        : Array.isArray((res as Record<string, unknown>)['data'])
          ? (res as Record<string, unknown>)['data'] as unknown[]
          : []
      return arr.map((t) => {
        const track = t as Record<string, unknown>
        return {
          id: track['id'] as number,
          title: track['title'] as string,
          artist: (track['artist'] ?? '') as string,
          album_image_url: (track['album_image_url'] ?? undefined) as string | undefined,
          duration: (track['duration'] ?? 0) as number,
          bandcamp_url: (track['bandcamp_url'] ?? undefined) as string | undefined,
          beatport_url: (track['beatport_url'] ?? undefined) as string | undefined,
          apple_music_url: (track['apple_music_url'] ?? undefined) as string | undefined,
          playlists: ((track['playlists'] ?? []) as { id: number; title: string }[]),
        }
      })
    } catch (err) {
      console.error('[auth:searchPlaylistTracks] error:', err)
      return []
    }
  })

  ipcMain.handle('auth:syncLibrary', async (_, trackIds: number[]) => {
    const token = await requireToken()
    return mfbRequest<{ synced: boolean; count: number }>('POST', '/library/sync', { token, body: { track_ids: trackIds } })
  })

  ipcMain.handle('auth:getPlaylist', async (_, id: number) => {
    const token = await loadToken()
    if (!token) return null
    try {
      const res = await mfbRequest<Record<string, unknown>>('GET', `/playlist/${id}`, { token })
      const rawSegments = (res['segments'] ?? []) as Record<string, unknown>[]
      return {
        id: res['id'] as number,
        title: res['title'] as string,
        description: (res['description'] ?? '') as string,
        segments: rawSegments.map((seg) => ({
          id: seg['id'] as number,
          name: seg['name'] as string,
          order: (seg['order'] ?? 0) as number,
          duration: (seg['duration'] ?? 0) as number,
          tracks: ((seg['tracks'] ?? []) as Record<string, unknown>[]).map((t) => ({
            id: t['id'] as number,
            title: t['title'] as string,
            artist: t['artist'] as string,
            duration: (t['duration'] ?? 0) as number,
            album_image_url: (t['album_image_url'] ?? '') as string,
            bandcamp_url: (t['bandcamp_url'] ?? undefined) as string | undefined,
            beatport_url: (t['beatport_url'] ?? undefined) as string | undefined,
            apple_music_url: (t['apple_music_url'] ?? undefined) as string | undefined,
          })),
        })),
      }
    } catch (err) {
      console.error('[auth:getPlaylist] error:', err)
      return null
    }
  })
}
