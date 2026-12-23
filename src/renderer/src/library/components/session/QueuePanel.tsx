import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { LibraryFile } from '../../types'
import { useUIStore } from '../../../uiStore'
import type { OpenSessionInMix } from '../../hooks/useOpenSessionInMix'
import { MIX_TRACK_DND_TYPE } from '../../lib/sessionDrag'
import { fillUpcoming, playQueueItem, playUpcomingTrack, reorderUpcoming, showMoreUpcoming, shuffleUpcoming } from '../../lib/sessionQueue'
import { QueueList } from './QueueList'

interface Props {
  openMix: OpenSessionInMix
  poolSize: number
  /** Track open in the cue editor. */
  selectedId: string | null
  onSelect: (id: string) => void
}

/** Up Next: queued tracks and tag generators, in playing order. */
export function QueuePanel({ openMix, poolSize, selectedId, onSelect }: Props): JSX.Element {
  const files = useLibraryStore((s) => s.files)
  const mixQueue = useLibraryStore((s) => s.mixQueue)
  const mixTailTags = useLibraryStore((s) => s.mixTailTags)
  const addQueueTrack = useLibraryStore((s) => s.addQueueTrack)
  const clearQueue = useLibraryStore((s) => s.clearQueue)
  const moveQueueItem = useLibraryStore((s) => s.moveQueueItem)
  const removeQueueItem = useLibraryStore((s) => s.removeQueueItem)
  const setQueueItemMatch = useLibraryStore((s) => s.setQueueItemMatch)
  const setQueueItemDuration = useLibraryStore((s) => s.setQueueItemDuration)
  const devEmpty = useUIStore((s) => s.devForceEmpty)

  const fileById = useMemo(() => new Map(files.map((f) => [f.id, f])), [files])
  useEffect(() => { fillUpcoming(mixQueue) }, [mixQueue, files])

  // For each generator: how many tracks it can draw from, and what's coming up.
  const tagPreviews = useMemo(() => {
    const m = new Map<string, { count: number; tracks: LibraryFile[] }>()
    for (const item of mixQueue) {
      if (item.kind !== 'tags') continue
      const count = files.filter((f) => f.filePath && (item.tags.length === 0
        ? true
        : item.matchMode === 'all' ? item.tags.every((t) => f.tags.includes(t)) : item.tags.some((t) => f.tags.includes(t)))).length
      const tracks = item.upcoming.map((id) => fileById.get(id)).filter((f): f is LibraryFile => !!f)
      m.set(item.id, { count, tracks })
    }
    return m
  }, [mixQueue, files, fileById])

  const [queueDragOver, setQueueDragOver] = useState(false)
  const onQueueDrop = useCallback((e: React.DragEvent): void => {
    const id = e.dataTransfer.getData(MIX_TRACK_DND_TYPE)
    setQueueDragOver(false)
    if (id) { e.preventDefault(); addQueueTrack(id) }
  }, [addQueueTrack])

  return (
    <>
      <div data-tour="session-queue" className="flex items-center justify-between px-4 pt-3 pb-1.5 shrink-0">
        <span className="text-[9px] uppercase tracking-widest text-gray-500">
          Up Next {mixQueue.length > 0 && <span className="tracking-normal text-gray-600 normal-case">· {mixQueue.length}</span>}
        </span>
        <div className="flex items-center gap-2">
          {mixQueue.length > 0 && (
            openMix.opening ? (
              <button type="button" onClick={openMix.cancel}
                className="flex items-center gap-1 text-[10px] text-gray-500 hover:text-gray-400 transition-colors">
                <svg className="w-2.5 h-2.5 animate-spin" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 1v2M6 9v2M1 6h2M9 6h2" /></svg>
                Cancel
              </button>
            ) : (
              <button type="button" onClick={openMix.open}
                title="Open the current queue as an editable timeline in Mix"
                className="flex items-center gap-1 text-[10px] text-gray-500 hover:text-gray-300 transition-colors">
                <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 3h10M1 6h10M1 9h6" />
                </svg>
                Open queue in Mix
              </button>
            )
          )}
          {mixQueue.length > 0 && (
            <>
              <span className="w-px h-3 bg-gray-700 shrink-0" />
              <button type="button" onClick={() => clearQueue()} className="text-[10px] text-gray-500 hover:text-gray-400 transition-colors">Clear</button>
            </>
          )}
        </div>
      </div>
      <div
        className={`flex-1 min-h-0 overflow-y-auto transition-colors ${queueDragOver ? 'bg-accent/5 ring-1 ring-inset ring-accent/40' : ''}`}
        onDragOver={(e) => { if (e.dataTransfer.types.includes(MIX_TRACK_DND_TYPE)) { e.preventDefault(); setQueueDragOver(true) } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setQueueDragOver(false) }}
        onDrop={onQueueDrop}
      >
        {(mixQueue.length === 0 || devEmpty) ? (
          <div
            className="m-4 flex flex-col items-center justify-center py-6 border-2 border-dashed rounded-lg gap-1.5 transition-colors"
            style={{ borderColor: queueDragOver ? '#6366f1' : '#2a2a3a', background: queueDragOver ? 'rgba(99,102,241,0.06)' : 'transparent' }}
          >
            <svg className="w-6 h-6 text-gray-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" />
            </svg>
            <span className="text-[11px] text-gray-500 text-center">
              {queueDragOver ? 'Drop to add to queue' : 'Drag tracks here to queue them'}
            </span>
            <span className="text-[10px] text-gray-600">Playing randomly from pool ({poolSize})</span>
          </div>
        ) : (
          <QueueList items={mixQueue} fileById={fileById} tagPreviews={tagPreviews} selectedId={selectedId}
            onMove={moveQueueItem} onRemove={removeQueueItem} onSelect={onSelect} onPlay={playQueueItem}
            onPlayUpcoming={playUpcomingTrack} onSetMatch={setQueueItemMatch} onSetDuration={setQueueItemDuration}
            onShowMore={showMoreUpcoming} onShuffleUpcoming={shuffleUpcoming} onReorderUpcoming={reorderUpcoming} />
        )}
        <div className="px-4 py-2 text-[10px] text-gray-600">
          then: {mixTailTags ? `random from ${mixTailTags.join(', ')}` : `random from pool (${poolSize})`}
        </div>
      </div>
    </>
  )
}
