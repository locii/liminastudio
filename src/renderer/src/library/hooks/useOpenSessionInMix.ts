import { useCallback, useRef, useState } from 'react'
import { openInMix } from '../../openInMix'
import { requestOpen } from '../../openGuard'
import { buildTwoTrackMix, buildTwoTrackMixFromRecording, type MixItem } from '../../buildLiminaMix'
import { useLibraryStore } from '../store/libraryStore'
import { materializeGroup } from '../lib/mixSelection'

/** The queue as explicit tracks: each generator is filled to its set length. */
function queueItems(): MixItem[] {
  const st = useLibraryStore.getState()
  const byId = new Map(st.files.map((f) => [f.id, f]))
  const items: MixItem[] = []
  const used = new Set<string>()
  for (const item of st.mixQueue) {
    if (item.kind === 'track') {
      const f = byId.get(item.fileId)
      if (f?.filePath && !used.has(f.id)) { items.push({ file: f }); used.add(f.id) }
    } else {
      const sourceIds = item.upcoming.length > 0
        ? item.upcoming
        : materializeGroup(item.tags, item.matchMode, item.feel, item.durationMin != null ? 300 : 15, used)
      const targetMs = (item.durationMin ?? 0) * 60000
      let accMs = 0
      for (const id of sourceIds) {
        if (item.durationMin != null && accMs >= targetMs) break
        const f = byId.get(id)
        if (!f?.filePath || used.has(f.id)) continue
        items.push({ file: f }); used.add(f.id); accMs += (f.duration || 0) * 1000
      }
    }
  }
  return items
}

type BuiltMix = Awaited<ReturnType<typeof buildTwoTrackMix>>

/** Builds the mix, or null when there's nothing to put in it. */
async function buildMix(recordedSessionId: string | null): Promise<BuiltMix | null> {
  const st = useLibraryStore.getState()
  const recorded = recordedSessionId ? st.mixSessions.find((s) => s.id === recordedSessionId) : undefined
  if (recorded && recorded.played.length > 0) {
    // Use the recording's own fades and timings instead of analysing the files.
    const byId = new Map(st.files.map((f) => [f.id, f]))
    const pairs = recorded.played.flatMap((p) => {
      const file = byId.get(p.fileId)
      return file ? [{ p, item: { file, title: p.title, artist: p.artist } }] : []
    })
    if (pairs.length === 0) return null
    return buildTwoTrackMixFromRecording(pairs.map((x) => x.item), pairs.map((x) => x.p))
  }
  const items = queueItems()
  return items.length > 0 ? buildTwoTrackMix(items) : null
}

export interface OpenSessionInMix {
  opening: boolean
  open: () => void
  cancel: () => void
}

/** Opens the loaded recording, or the current queue, as an editable timeline in Mix. */
export function useOpenSessionInMix(recordedSessionId: string | null): OpenSessionInMix {
  const [opening, setOpening] = useState(false)
  // Each attempt gets a number, so a cancelled one can't open after a later one starts.
  const attempt = useRef(0)

  const open = useCallback(() => {
    const mine = ++attempt.current
    setOpening(true)
    buildMix(recordedSessionId)
      .then((built) => {
        if (built && attempt.current === mine) requestOpen('mix', () => openInMix(JSON.stringify(built)))
      })
      .catch((e: unknown) => console.error('[openSessionInMix] failed', e))
      .finally(() => { if (attempt.current === mine) setOpening(false) })
  }, [recordedSessionId])

  const cancel = useCallback(() => {
    attempt.current++
    setOpening(false)
  }, [])

  return { opening, open, cancel }
}
