import { useLibraryStore } from '../store/libraryStore'
import type { MixQueueItem } from '../store/libraryStore'
import type { LibraryFile } from '../types'
import { getMixEngine } from './mixEngineSingleton'
import { materializeGroup } from './mixSelection'

/** What Session Mode can do with its Up Next queue. A "tag generator" is a queue
 *  item that keeps picking tracks with certain tags; `upcoming` holds its picks. */

/** Pick each generator's first tracks, so its preview is what will really play. */
export function fillUpcoming(queue: MixQueueItem[]): void {
  const st = useLibraryStore.getState()
  for (const item of queue) {
    if (item.kind === 'tags' && item.upcoming.length === 0) {
      const ids = materializeGroup(item.tags, item.matchMode, item.feel, 10, new Set(st.playedIds))
      if (ids.length > 0) st.setQueueItemUpcoming(item.id, ids)
    }
  }
}

/** Pick the generator's next batch of tracks. */
export function showMoreUpcoming(itemId: string): void {
  const st = useLibraryStore.getState()
  const item = st.mixQueue.find((q) => q.id === itemId)
  if (!item || item.kind !== 'tags') return
  const more = materializeGroup(item.tags, item.matchMode, item.feel, 10, new Set([...item.upcoming, ...st.playedIds]))
  if (more.length > 0) st.setQueueItemUpcoming(itemId, [...item.upcoming, ...more])
}

/** Shuffle a generator's upcoming tracks. Playback follows this order. */
export function shuffleUpcoming(itemId: string): void {
  const st = useLibraryStore.getState()
  const item = st.mixQueue.find((q) => q.id === itemId)
  if (!item || item.kind !== 'tags') return
  const ids = [...item.upcoming]
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]] }
  st.setQueueItemUpcoming(itemId, ids)
}

/** Move one track within a generator's upcoming list. */
export function reorderUpcoming(itemId: string, fromId: string, toId: string): void {
  const st = useLibraryStore.getState()
  const item = st.mixQueue.find((q) => q.id === itemId)
  if (!item || item.kind !== 'tags') return
  const ids = [...item.upcoming]
  const from = ids.indexOf(fromId)
  const to = ids.indexOf(toId)
  if (from < 0 || to < 0 || from === to) return
  const [m] = ids.splice(from, 1)
  ids.splice(to, 0, m)
  st.setQueueItemUpcoming(itemId, ids)
}

/** Fade to a queue item now, dropping everything queued before it. */
export function playQueueItem(item: MixQueueItem): void {
  const st = useLibraryStore.getState()
  if (item.kind === 'track') {
    const f = st.files.find((x) => x.id === item.fileId)
    if (f) {
      getMixEngine().fadeTo(f)
      st.dropQueueBefore(item.id) // skip ahead — discard everything queued before it
      st.removeQueueItem(item.id) // then consume it (now playing)
    }
  } else {
    // Start this generator off: make it the queue front + the tail, and play
    // the head of its materialised list (so it matches the ghost preview).
    st.setMixTailTags(item.tags)
    st.dropQueueBefore(item.id)
    const curId = getMixEngine().currentFile?.id ?? null
    const up = item.upcoming.filter((id) => id !== curId)
    const nextId = up[0]
    const f = nextId ? st.files.find((x) => x.id === nextId) : null
    if (f) {
      getMixEngine().fadeTo(f)
      st.setQueueItemUpcoming(item.id, up.slice(1))
    }
  }
}

/** Take a track out of a generator's list, so it doesn't come round again. */
export function consumeFromUpcoming(itemId: string, fileId: string): void {
  const st = useLibraryStore.getState()
  const item = st.mixQueue.find((q) => q.id === itemId)
  if (item && item.kind === 'tags') st.setQueueItemUpcoming(itemId, item.upcoming.filter((x) => x !== fileId))
}

/** Play a track picked from a generator's list. */
export function playUpcomingTrack(itemId: string, f: LibraryFile): void {
  consumeFromUpcoming(itemId, f.id)
  getMixEngine().fadeTo(f)
}

/** Queue a tag at the front as a generator and fade into it. */
export function startTagNow(tag: string): void {
  const st = useLibraryStore.getState()
  st.addQueueTagsFront([tag], st.mixMatchMode, st.mixFeatureTargets)
  const item = useLibraryStore.getState().mixQueue[0]
  if (item && item.kind === 'tags') playQueueItem(item)
}

/** Queue the tracks of an online playlist that are in the library. */
export async function addPlaylistToQueue(playlistId: number): Promise<void> {
  const detail = await window.electronAPI.getPlaylist(playlistId)
  if (!detail) return
  const st = useLibraryStore.getState()
  const byMfbId = new Map<number, LibraryFile>()
  for (const f of st.files) if (f.mfbTrackId != null) byMfbId.set(f.mfbTrackId, f)
  for (const seg of detail.segments) for (const t of seg.tracks) {
    const f = byMfbId.get(t.id)
    if (f) st.addQueueTrack(f.id)
  }
}

/** The session plan (now playing, then Up Next) as plain text. */
export function tracklistText(): string {
  const st = useLibraryStore.getState()
  const byId = new Map(st.files.map((f) => [f.id, f]))
  const label = (f: LibraryFile | undefined): string =>
    f ? `${f.trackTitle || f.fileName}${f.artist ? ` — ${f.artist}` : ''}` : '(missing track)'
  const lines: string[] = ['Session tracklist', '']
  const curId = st.mixPlayback.current?.id
  if (curId) lines.push(`▶ ${label(byId.get(curId))}`)
  for (const item of st.mixQueue) {
    if (item.kind === 'track') lines.push(label(byId.get(item.fileId)))
    else {
      lines.push(`[${item.tags.join(', ') || 'any'}]${item.durationMin ? ` · ${item.durationMin}m` : ''}`)
      for (const id of item.upcoming) lines.push(`  ${label(byId.get(id))}`)
    }
  }
  lines.push('', `then: ${st.mixTailTags ? `random from ${st.mixTailTags.join(', ')}` : 'random from pool'}`)
  return lines.join('\n')
}

/** The files the session will play: queued tracks and each generator's upcoming ones. */
export function queuedFiles(): LibraryFile[] {
  const st = useLibraryStore.getState()
  const byId = new Map(st.files.map((f) => [f.id, f]))
  return st.mixQueue
    .flatMap((q) => (q.kind === 'track' ? [q.fileId] : q.upcoming))
    .map((id) => byId.get(id))
    .filter((f): f is LibraryFile => !!f)
}
