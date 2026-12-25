import { useLibraryStore } from '../store/libraryStore'
import type { MfbRefreshItem } from '../store/libraryStore'
import type { LibraryFile } from '../types'
import { mfbTagNames, reconcileTags, hourPhase, hasRealFeatures } from './mfbTags'
import { isProRequired } from '../../proRequired'

let running = false
let cancelRequested = false

/** Request the running MFB resync stop after the current track. No-op if idle. */
export function cancelMfbRefresh(): void {
  if (running) cancelRequested = true
}

// Matched tracks rarely change, so keep a gentle gap between fetches — this is a
// background housekeeping pass, not something the user is waiting on. Mirrors the
// throttling the indexer/feature-scan use to stay under the MFB rate limit.
const REQUEST_GAP_MS = 1000

/**
 * Silent, non-destructive resync of already-matched tracks against the live MFB
 * catalogue. For every file with an `mfbTrackId` it re-fetches the track detail
 * (`mfb:getTrack`, which carries fresh audio_features + tags) and applies:
 *   - audio_features (only when real, not mid-enrichment nulls)
 *   - system tags — added/removed to match the catalogue, while user-added tags
 *     are preserved (see reconcileTags)
 *   - breathwork phase, album art and Bandcamp link
 * The MFB match itself and notes are left untouched.
 *
 * Publishes a per-track log to `mfbRefresh` (drives the "Syncing" pill + its log
 * modal). Runs as a background job (like reindexing) once per session.
 * Idempotent: a second call while running is a no-op; bails on logout mid-pass.
 *
 * Incremental by default: after the first full pass, only tracks whose MFB
 * `updated_at` has changed since we last synced them are re-fetched (the
 * lightweight catalogue carries `updated_at`). Pass `{ force: true }` to re-fetch
 * every matched track regardless (the "Rescan Audio Features" action).
 *
 * The catalogue lists only what the account can open, so a free account's files
 * matched to other tracks are left out, saved data untouched. Nothing is recorded
 * on them: once the account has Pro the tracks are listed again and sync as usual.
 */
export async function runMfbRefresh(opts: { force?: boolean } = {}): Promise<void> {
  if (running) return
  if (!useLibraryStore.getState().userAccount) return
  running = true
  cancelRequested = false
  const { force = false } = opts
  const update = useLibraryStore.getState().updateFile
  const setProgress = useLibraryStore.getState().setMfbRefresh
  // Hoisted so the finally block can leave the final statuses on screen.
  let items: MfbRefreshItem[] = []
  try {
    // Change-map { trackId: updated_at } from the (cached) catalogue — used both
    // to decide what changed and to stamp mfbSyncedAt. If it fails we fall back to
    // a full pass rather than skipping the sync entirely.
    let updatedMap: Record<number, string | null> | null = null
    try { updatedMap = await window.electronAPI.mfbGetUpdatedMap() } catch { /* full pass */ }

    const todo = useLibraryStore.getState().files
      .filter((f) => f.mfbApplied && f.mfbTrackId != null)
      // Incremental: keep a track only if the account can open it, and it was
      // never synced or its upstream updated_at differs from what we last applied.
      // An empty map is a real answer (a free account with no playlists), not a
      // failed one. Force keeps everything.
      .filter((f) => {
        if (force || !updatedMap) return true
        const trackId = f.mfbTrackId as number
        if (!(trackId in updatedMap)) return false
        const upstream = updatedMap[trackId]
        return !upstream || !f.mfbSyncedAt || upstream !== f.mfbSyncedAt
      })
      .map((f) => ({ id: f.id, trackId: f.mfbTrackId as number, fileName: f.fileName, title: f.trackTitle || f.fileName, upstream: updatedMap?.[f.mfbTrackId as number] }))
    const total = todo.length
    if (total === 0) return

    // Snapshot the working set up front so the log can show the full queue.
    items = todo.map((t) => ({ fileId: t.id, fileName: t.fileName, title: t.title, status: 'queued' }))
    const publish = (done: number): void => setProgress({ running: true, done, total, items: [...items] })
    publish(0)

    let synced = 0
    for (let i = 0; i < todo.length; i++) {
      if (cancelRequested) break
      if (!useLibraryStore.getState().userAccount) break // logged out mid-pass
      const { id, trackId, upstream } = todo[i]
      items[i].status = 'syncing'
      publish(i)
      let result: MfbRefreshItem['status'] = 'failed'
      try {
        const detail = await window.electronAPI.mfbGetTrack(trackId)
        const cur = useLibraryStore.getState().files.find((f) => f.id === id)
        if (detail?.id && cur) {
          const { tags, mfbTags } = reconcileTags(cur.tags, cur.mfbTags, mfbTagNames(detail.tags))
          const patch: Partial<LibraryFile> = { tags, mfbTags }
          if (hasRealFeatures(detail.audio_features)) {
            patch.audioFeatures = detail.audio_features
            patch.audioFeaturesEstimated = false
          }
          const phase = hourPhase(detail.tags)
          if (phase) patch.breathworkPhase = phase
          if (detail.streaming?.bandcamp_url) patch.bandcampUrl = detail.streaming.bandcamp_url
          if (detail.album?.image_url) patch.albumImageUrl = detail.album.image_url
          // Stamp the upstream updated_at so the next incremental pass skips this
          // track until it changes again on MFB.
          if (upstream) patch.mfbSyncedAt = upstream
          update(id, patch)
          result = 'synced'
          synced++
        }
      } catch (err) {
        // Anything else is transient (network / rate limit): the next session retries.
        if (isProRequired(err)) result = 'needsPro'
      }
      items[i].status = result
      publish(i + 1)
      await new Promise((r) => setTimeout(r, REQUEST_GAP_MS))
    }
    console.log(`[mfbRefresh] synced ${synced}/${total} matched tracks`)
  } finally {
    running = false
    // Keep the final per-track statuses visible (log stays readable); the pill
    // hides on running=false. Cleared on the next run.
    setProgress({ running: false, done: items.length, total: items.length, items })
  }
}
