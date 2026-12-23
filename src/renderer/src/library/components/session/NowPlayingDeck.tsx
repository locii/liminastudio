import { useCallback, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { LibraryFile } from '../../types'
import { useUIStore } from '../../../uiStore'
import { NowPlayingProgress, NowPlayingStatus } from '../NowPlaying'
import { getMixEngine } from '../../lib/mixEngineSingleton'
import { MIX_QUEUE_DND_TYPE, MIX_TRACK_DND_TYPE, MIX_UPCOMING_ITEM_DND } from '../../lib/sessionDrag'
import { consumeFromUpcoming, playQueueItem } from '../../lib/sessionQueue'

/** The playing track. Drop a track or queue item on it to fade that in. */
export function NowPlayingDeck({ cur, onSelect }: { cur: LibraryFile | null; onSelect: (id: string) => void }): JSX.Element {
  const devEmpty = useUIStore((s) => s.devForceEmpty)
  const [dragOver, setDragOver] = useState(false)
  const onDrop = useCallback((e: React.DragEvent): void => {
    e.preventDefault(); setDragOver(false)
    const st = useLibraryStore.getState()
    // An Up-Next queue item dropped here → play it now (skip ahead + consume it).
    const queueItemId = e.dataTransfer.getData(MIX_QUEUE_DND_TYPE)
    if (queueItemId) {
      const item = st.mixQueue.find((q) => q.id === queueItemId)
      if (item) playQueueItem(item)
      return
    }
    const id = e.dataTransfer.getData(MIX_TRACK_DND_TYPE)
    const fromItem = e.dataTransfer.getData(MIX_UPCOMING_ITEM_DND)
    const f = id ? st.files.find((x) => x.id === id) : null
    if (f) getMixEngine().fadeTo(f)
    // Dragged out of a tag generator's list → consume it from that generator.
    if (f && fromItem) consumeFromUpcoming(fromItem, f.id)
  }, [])

  return (
    <div
      onDragOver={(e) => { if (e.dataTransfer.types.includes(MIX_TRACK_DND_TYPE) || e.dataTransfer.types.includes(MIX_QUEUE_DND_TYPE)) { e.preventDefault(); setDragOver(true) } }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      className={`p-2 border-b shrink-0 border-surface-border transition-colors ${dragOver ? 'bg-accent/10 ring-1 ring-inset ring-accent/40' : ''}`}
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-[9px] uppercase tracking-widest text-gray-500">
          Now Playing{dragOver && <span className="tracking-normal normal-case text-accent"> — drop to fade in</span>}
        </span>
        <NowPlayingStatus cur={cur} />
      </div>
      {(!cur || devEmpty) ? (
        <div
          className="flex flex-col items-center justify-center gap-2 py-8 m-2 mt-2 mb-4 transition-colors border-2 border-dashed rounded-lg"
          style={{ borderColor: dragOver ? '#6366f1' : '#2a2a3a', background: dragOver ? 'rgba(99,102,241,0.06)' : 'transparent' }}
        >
          <svg className="text-gray-600 w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 19V6l12-3v13" /><circle cx="6" cy="19" r="3" /><circle cx="18" cy="16" r="3" />
          </svg>
          <span className="text-[11px] text-gray-500">
            {dragOver ? 'Drop to start playing' : 'Drag a track here to start'}
          </span>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 mt-2">
            {cur.albumImageUrl ? (
              <img src={cur.albumImageUrl} alt="" className="object-cover rounded w-11 h-11 shrink-0" />
            ) : (
              <div className="flex items-center justify-center rounded w-11 h-11 shrink-0 bg-surface-hover">
                <svg className="w-4 h-4 text-gray-500" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z" /></svg>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-[15px] text-gray-100 truncate">{cur.trackTitle || cur.fileName}</div>
              {cur.artist && <div className="text-[12px] text-gray-500 truncate mt-0.5">{cur.artist}</div>}
            </div>
            <button type="button" onClick={() => onSelect(cur.id)}
              className="flex items-center justify-center w-5 h-5 text-gray-500 transition-colors rounded shrink-0 hover:text-accent hover:bg-accent/10"
              title="View this track's fade points and curves">
              <svg className="w-3 h-3" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
                <path d="M1 7h1.5M11.5 7H13M4 4v6M6 2.5v9M8 4.5v5M10 3.5v7" />
              </svg>
            </button>
            <button type="button" onClick={() => getMixEngine().stop()}
              className="flex items-center justify-center w-5 h-5 text-gray-500 transition-colors rounded shrink-0 hover:text-red-400 hover:bg-red-500/10"
              title="Clear the current track">
              <svg className="w-3 h-3" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2 2l6 6M8 2l-6 6" /></svg>
            </button>
          </div>

          <NowPlayingProgress cur={cur} onSeek={(sec) => getMixEngine().seekFadeTo(sec)} />
        </>
      )}
    </div>
  )
}
