import { ipcMain } from 'electron'
import { inTurn } from '../inTurn'
import { loadToken, mfbRequest, requireToken } from '../mfbClient'
import { bestMatch, rankMatches } from '../trackMatcher'
import type { CatalogueTrack, MatchEntry } from '../trackMatcher'
import type { MfbSearchResult, MfbTrackDetail, SpotifySearchCandidate } from '../../shared/types'

/** Matching runs in the background, so it can wait out the service's whole
 *  one-minute limit instead of recording a match without its tags. */
const MATCH_RETRY_WAIT_MS = 65_000

/** The service allows 180 requests a minute per user and briefly blocks bursts.
 *  This leaves room for the background sync and for whatever the user does. */
const MATCH_REQUEST_GAP_MS = 500

let catalogueCache: CatalogueTrack[] | null = null
let catalogueCacheTime = 0
let catalogueCacheAuthed = false
const CACHE_TTL_MS = 60 * 60 * 1000 // 1 hour

async function getCatalogue(): Promise<CatalogueTrack[]> {
  const token = await requireToken()
  // Bust cache if auth state changed (logged in/out since last fetch)
  if (catalogueCache && Date.now() - catalogueCacheTime < CACHE_TTL_MS && catalogueCacheAuthed) {
    return catalogueCache
  }
  console.log('[mfb] fetching catalogue (authenticated)...')
  catalogueCache = await mfbRequest<CatalogueTrack[]>('GET', '/tracks', { token })
  catalogueCacheTime = Date.now()
  catalogueCacheAuthed = true
  console.log('[mfb] catalogue loaded:', catalogueCache.length, 'tracks')
  return catalogueCache
}

export function registerMfbMatchHandlers(): void {
  ipcMain.handle('mfb:catalogueSearch', async (_, query: string) => {
    const catalogue = await getCatalogue()
    const terms = query.toLowerCase().trim().split(/\s+/).filter((t) => t.length > 0)
    if (terms.length === 0) return []
    return catalogue
      .map((track) => {
        const haystack = `${track.title} ${track.artist} ${track.album}`.toLowerCase()
        const hits = terms.filter((t) => haystack.includes(t)).length
        return { ...track, hits }
      })
      .filter((r) => r.hits > 0)
      .sort((a, b) => b.hits - a.hits || a.title.localeCompare(b.title))
      .slice(0, 20)
      .map(({ hits: _, ...r }) => r)
  })

  // Search by title, artist or album on the server.
  ipcMain.handle('mfb:searchTracks', async (_, query: string): Promise<MfbSearchResult[]> => {
    const q = query.trim()
    if (!q) return []
    const token = await requireToken()
    const { results } = await mfbRequest<{ results: MfbSearchResult[] }>(
      'GET', `/tracks/search?q=${encodeURIComponent(q)}&limit=8`, { token },
    )
    return results
  })

  ipcMain.handle('mfb:getTrack', async (_, id: number) => {
    const token = await requireToken()
    return mfbRequest<MfbTrackDetail>('GET', `/tracks/${id}`, { token })
  })

  ipcMain.handle('mfb:matchTracks', async (_, entries: MatchEntry[]) => {
    const catalogue = await getCatalogue() // throws NOT_AUTHENTICATED if no token
    const token = await loadToken()
    const THRESHOLD = 0.25

    const scored = entries.map((entry) => {
      const { track: bestTrack, score: bestScore } = bestMatch(entry, catalogue)
      console.log(
        '[mfb:match]',
        entry.filename,
        bestTrack && bestScore >= THRESHOLD ? `→ "${bestTrack.title}" (${bestScore.toFixed(2)})` : `no match (best: ${bestScore.toFixed(2)})`
      )
      return { entry, bestTrack: bestScore >= THRESHOLD ? bestTrack : null, bestScore }
    })
    const unmatched = scored
      .filter((s) => !s.bestTrack)
      .map((s) => ({ id: s.entry.id, track: null, confidence: s.bestScore }))
    const found = scored.flatMap(({ entry, bestTrack, bestScore }) => (bestTrack ? [{ entry, bestTrack, bestScore }] : []))

    const matched = await inTurn(found, MATCH_REQUEST_GAP_MS, async ({ entry, bestTrack, bestScore }) => {
      try {
        const full = await mfbRequest<MfbTrackDetail>('GET', `/tracks/${bestTrack.id}`, { token, retryWaitMs: MATCH_RETRY_WAIT_MS })
        return {
          id: entry.id,
          track: {
            id: full.id,
            title: full.title,
            slug: bestTrack.slug ?? '',
            artists: full.artists ?? [],
            // A track doesn't have to belong to an album.
            album: full.album ?? { id: 0, title: '', image_url: null },
            tags: full.tags ?? {},
            description: full.description ?? '',
            audio_features: full.audio_features,
            streaming: full.streaming,
          },
          confidence: bestScore,
        }
      } catch {
        return {
          id: entry.id,
          track: {
            id: bestTrack.id,
            title: bestTrack.title,
            slug: bestTrack.slug ?? '',
            artists: [{ id: 0, name: bestTrack.artist }],
            album: { id: 0, title: bestTrack.album, image_url: '' },
            tags: {},
            description: '',
          },
          confidence: bestScore,
        }
      }
    })
    return [...matched, ...unmatched]
  })

  ipcMain.handle('mfb:rankMatches', async (_, entry: MatchEntry) => {
    const catalogue = await getCatalogue()
    return rankMatches(entry, catalogue)
  })

  // Match a local file against Spotify (server-side) and mint it as a private,
  // user-owned catalogue track it can inherit real features from. Returns the
  // new/existing track id, or { id: null, reason } when there's no confident
  // duration-matched Spotify result (client falls back to its local estimate).
  // Free-text Spotify search (server-side), returning candidates in Spotify's
  // own relevance order for the user to pick from.
  ipcMain.handle('spotify:search', async (_, q: string) => {
    const token = await requireToken()
    return mfbRequest<{ candidates: SpotifySearchCandidate[]; error?: string }>(
      'GET', `/tracks/spotify-search?q=${encodeURIComponent(q)}`, { token },
    )
  })

  ipcMain.handle(
    'spotify:import',
    async (_, entry: { spotify_id?: string; title?: string; artist?: string; album?: string; duration?: number }) => {
      const token = await requireToken()
      try {
        return await mfbRequest<{ id: number | null; spotify_id?: string; enriching?: boolean; reason?: string }>(
          'POST', '/tracks/import-from-spotify', { token, body: entry },
        )
      } catch (err) {
        console.error('[spotify:import] request error:', err instanceof Error ? err.message : err)
        throw err
      }
    }
  )

  ipcMain.handle('mfb:clearCatalogue', () => {
    catalogueCache = null
    catalogueCacheTime = 0
    catalogueCacheAuthed = false
  })

  // Curated Session Mode presets served from MFB. Reads are open to any signed-in
  // Limina user; writes are admin-only (enforced server-side, user 1).
  ipcMain.handle('presets:list', async () => {
    const token = await loadToken()
    try {
      return await mfbRequest<unknown[]>('GET', '/session-presets', { token })
    } catch (e) {
      console.error('[presets:list] error:', e instanceof Error ? e.message : e)
      return []
    }
  })
  ipcMain.handle('presets:save', async (_, preset: { name: string; payload: unknown; sort_order?: number }) => {
    const token = await loadToken()
    return mfbRequest('POST', '/session-presets', { token, body: preset })
  })
  ipcMain.handle('presets:delete', async (_, id: number) => {
    const token = await loadToken()
    return mfbRequest('DELETE', `/session-presets/${id}`, { token })
  })

  // Lightweight change-map for the renderer's incremental MFB resync:
  // { trackId: updated_at }. Reuses the hourly catalogue cache (no extra fetch).
  ipcMain.handle('mfb:getUpdatedMap', async () => {
    const catalogue = await getCatalogue()
    const map: Record<number, string> = {}
    for (const t of catalogue) if (t.updated_at) map[t.id] = t.updated_at
    return map
  })
}
