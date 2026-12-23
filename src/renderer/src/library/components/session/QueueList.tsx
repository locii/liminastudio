import { memo, useState } from 'react'
import type { LibraryFile } from '../../types'
import type { MixQueueItem } from '../../store/libraryStore'
import { MIX_QUEUE_DND_TYPE, MIX_TRACK_DND_TYPE, MIX_UPCOMING_ITEM_DND } from '../../lib/sessionDrag'
import { MIX_FEATURES } from '../../lib/mixFeatures'
import { PreviewIconButton } from './PreviewIconButton'

// --- Up-Next queue (tracks + tag-group generators) -------------------------
const QUEUE_DURATIONS: (number | null)[] = [null, 2, 5, 10, 15, 20, 30, 45, 60]
const nextDuration = (d: number | null): number | null => {
  const i = QUEUE_DURATIONS.findIndex((x) => x === d)
  return QUEUE_DURATIONS[(i + 1) % QUEUE_DURATIONS.length]
}

export const QueueList = memo(function QueueList({ items, fileById, tagPreviews, selectedId, onMove, onRemove, onSelect, onPlay, onPlayUpcoming, onSetMatch, onSetDuration, onShowMore, onShuffleUpcoming, onReorderUpcoming }: {
  items: MixQueueItem[]
  fileById: Map<string, LibraryFile>
  tagPreviews: Map<string, { count: number; tracks: LibraryFile[] }>
  selectedId: string | null
  onMove: (fromId: string, toId: string) => void
  onRemove: (id: string) => void
  onSelect: (id: string) => void
  onPlay: (item: MixQueueItem) => void
  onPlayUpcoming: (itemId: string, f: LibraryFile) => void
  onSetMatch: (id: string, mode: 'any' | 'all') => void
  onSetDuration: (id: string, min: number | null) => void
  onShowMore: (id: string) => void
  onShuffleUpcoming: (id: string) => void
  onReorderUpcoming: (itemId: string, fromId: string, toId: string) => void
}): JSX.Element {
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  // Drag state for reordering tracks *within* a tag generator's upcoming list.
  const [upDrag, setUpDrag] = useState<{ itemId: string; fromId: string } | null>(null)
  const [upOverId, setUpOverId] = useState<string | null>(null)
  // Inline duration entry: which generator is being typed into, + its draft value.
  const [durEditId, setDurEditId] = useState<string | null>(null)
  const [durDraft, setDurDraft] = useState('')
  const commitDuration = (id: string): void => {
    const n = Math.round(Number(durDraft))
    onSetDuration(id, durDraft.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null)
    setDurEditId(null)
  }
  // How many upcoming tracks each tag-generator reveals (grows by 10).
  const [shownCount, setShownCount] = useState<Record<string, number>>({})
  // Which tag-generators have their upcoming list collapsed (expanded by default).
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  return (
    <>
      {items.map((item, i) => {
        const file = item.kind === 'track' ? fileById.get(item.fileId) : null
        const preview = item.kind === 'tags' ? tagPreviews.get(item.id) : undefined
        return (
          <div key={item.id}>
            <div draggable
              onDoubleClick={() => onPlay(item)}
              onDragStart={(e) => { setDragId(item.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData(MIX_QUEUE_DND_TYPE, item.id) }}
              onDragOver={(e) => { e.preventDefault(); if (overId !== item.id) setOverId(item.id) }}
              onDrop={(e) => { e.preventDefault(); if (dragId) onMove(dragId, item.id); setDragId(null); setOverId(null) }}
              onDragEnd={() => { setDragId(null); setOverId(null) }}
              title={item.kind === 'track' ? 'Double-click to play now' : 'Double-click to start this generator'}
              className={`group flex items-center gap-2 px-4 py-1.5 text-[11px] cursor-grab active:cursor-grabbing transition-colors ${
                selectedId && file?.id === selectedId ? 'bg-accent/10 text-gray-200' : 'text-gray-400 hover:bg-surface-hover'
              } ${overId === item.id && dragId && dragId !== item.id ? 'border-t border-accent' : 'border-t border-transparent'} ${dragId === item.id ? 'opacity-40' : ''}`}>
              <svg className="w-3 h-3 text-gray-600 shrink-0" viewBox="0 0 12 12" fill="currentColor"><circle cx="4" cy="3" r="1" /><circle cx="8" cy="3" r="1" /><circle cx="4" cy="6" r="1" /><circle cx="8" cy="6" r="1" /><circle cx="4" cy="9" r="1" /><circle cx="8" cy="9" r="1" /></svg>
              <span className="w-4 text-right text-gray-600 tabular-nums">{i + 1}</span>
              {item.kind === 'track' ? (
                <>
                  <span className="flex-1 truncate">{file ? (file.trackTitle || file.fileName) : <span className="italic text-gray-600">missing track</span>}</span>
                  {file?.artist && <span className="truncate text-gray-500 max-w-[30%]">{file.artist}</span>}
                  {file && <PreviewIconButton onClick={(e) => { e.stopPropagation(); onSelect(file.id) }} />}
                </>
              ) : (
                <span className="flex-1 inline-flex items-center gap-1.5 min-w-0">
                  {preview && preview.tracks.length > 0 ? (
                    <button type="button" onClick={(e) => { e.stopPropagation(); setCollapsed((c) => ({ ...c, [item.id]: !c[item.id] })) }}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className="text-gray-500 transition-colors shrink-0 hover:text-accent"
                      title={collapsed[item.id] ? 'Show queued tracks' : 'Hide queued tracks'}>
                      <svg className={`w-2.5 h-2.5 transition-transform ${collapsed[item.id] ? '' : 'rotate-90'}`} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 2l4 3-4 3" /></svg>
                    </button>
                  ) : (
                    <span className="w-2.5 shrink-0" />
                  )}
                  <svg className="w-3 h-3 shrink-0 text-accent/70" viewBox="0 0 12 12" fill="currentColor" aria-label="Tag generator"><title>Tag generator — auto-plays library tracks matching these tags</title><path d="M1.5 2A1.5 1.5 0 013 .5h3.9a1.5 1.5 0 011 .4l3.1 3.2a1.5 1.5 0 010 2.1L7.9 9.3a1.5 1.5 0 01-2.1 0L2.4 5.9A1.5 1.5 0 012 4.9V2z" /></svg>
                  <span className="truncate text-accent/90"
                    title={item.tags.length > 0 ? `Plays tracks tagged ${item.tags.join(item.matchMode === 'all' ? ' AND ' : ' OR ')}` : 'Plays random tracks from the whole pool (no tag filter)'}>
                    {item.tags.length > 0 ? item.tags.join(item.matchMode === 'all' ? ' + ' : ', ') : 'all tracks'}
                  </span>
                  {item.tags.length > 1 && (
                    <button type="button" onClick={(e) => { e.stopPropagation(); onSetMatch(item.id, item.matchMode === 'all' ? 'any' : 'all') }}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className="shrink-0 px-1 rounded text-[9px] tracking-wide text-gray-500 hover:text-accent bg-surface-panel border border-surface-border transition-colors"
                      title={item.matchMode === 'all' ? 'Matches tracks with ALL these tags — click for ANY' : 'Matches tracks with ANY of these tags — click for ALL'}>
                      {item.matchMode === 'all' ? 'ALL' : 'ANY'}
                    </button>
                  )}
                  {Object.entries(item.feel).map(([k, wt]) => {
                    const feat = MIX_FEATURES.find((ff) => ff.key === k)
                    if (!feat) return null
                    return <span key={k} className="shrink-0 text-[9px] tabular-nums" style={{ color: feat.color }}
                      title={`Feel EQ · ${feat.label}: ${wt > 0 ? 'boost' : 'cut'} ${Math.abs(Math.round(wt * 100))} (favours tracks ${wt > 0 ? 'higher' : 'lower'} in ${feat.label.toLowerCase()})`}>{feat.short} {wt > 0 ? '+' : ''}{Math.round(wt * 100)}</span>
                  })}
                  {durEditId === item.id ? (
                    <span className="inline-flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                      <input autoFocus type="number" min={0} value={durDraft}
                        onChange={(e) => setDurDraft(e.target.value)}
                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commitDuration(item.id); else if (e.key === 'Escape') setDurEditId(null) }}
                        onBlur={() => commitDuration(item.id)}
                        placeholder="∞"
                        className="w-9 px-1 rounded-l text-[9px] tabular-nums text-gray-200 bg-surface-panel border border-accent/50 outline-none" />
                      <span className="px-1 rounded-r text-[9px] text-gray-500 bg-surface-panel border border-l-0 border-accent/50">m</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center shrink-0">
                      <button type="button" onClick={(e) => { e.stopPropagation(); onSetDuration(item.id, nextDuration(item.durationMin)) }}
                        onDoubleClick={(e) => e.stopPropagation()}
                        className="px-1 rounded-l text-[9px] tabular-nums text-gray-500 hover:text-accent bg-surface-panel border border-surface-border transition-colors"
                        title="How long this generator plays before the queue advances — click to cycle presets">
                        {item.durationMin == null ? '∞' : `${item.durationMin}m`}
                      </button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); setDurDraft(item.durationMin?.toString() ?? ''); setDurEditId(item.id) }}
                        className="flex items-center px-0.5 rounded-r border border-l-0 border-surface-border text-gray-500 hover:text-accent bg-surface-panel transition-colors"
                        title="Type a specific length in minutes (e.g. 8)">
                        <svg className="w-2.5 h-2.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 1.5l2 2L4 10l-2.5.5L2 8z" /></svg>
                      </button>
                    </span>
                  )}
                  <span className="text-gray-600 shrink-0 tabular-nums"
                    title={preview ? `${preview.count} matching track${preview.count === 1 ? '' : 's'} in your library` : 'Random tracks from the pool (no tag filter)'}>
                    {preview ? `${preview.count}` : 'random'}
                  </span>
                </span>
              )}
              <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(item.id) }}
                className="flex items-center justify-center w-4 h-4 text-gray-600 transition-all opacity-0 shrink-0 group-hover:opacity-100 hover:text-gray-300" title="Remove">
                <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2 2l6 6M8 2l-6 6" /></svg>
              </button>
            </div>
            {/* Upcoming tracks — next 10, expandable, drag to reorder; click one to play now */}
            {item.kind === 'tags' && !collapsed[item.id] && preview && preview.tracks.length > 0 && (() => {
              const shown = shownCount[item.id] ?? 10
              const visible = preview.tracks.slice(0, shown)
              const canShowMore = shown < preview.count
              return (
                <div className="pb-1.5 pl-10 pr-4">
                  <div className="flex items-center gap-1.5 py-0.5 text-[9px] text-gray-600">
                    <span className="tracking-wide uppercase">Next {visible.length}{preview.count > preview.tracks.length ? ` of ${preview.count}` : ''}</span>
                    {preview.tracks.length > 1 && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); onShuffleUpcoming(item.id) }}
                        className="inline-flex items-center gap-1 px-1 ml-auto text-gray-500 transition-colors border rounded hover:text-accent bg-surface-panel border-surface-border" title="Shuffle these tracks">
                        <span aria-hidden>⟳</span> Random
                      </button>
                    )}
                  </div>
                  {visible.map((f, idx) => (
                    <div key={f.id} draggable
                      onDoubleClick={() => onPlayUpcoming(item.id, f)}
                      onDragStart={(e) => {
                        setUpDrag({ itemId: item.id, fromId: f.id })
                        e.dataTransfer.effectAllowed = 'copyMove'
                        // Reorder within the list AND drag out like a pool track (drop on
                        // Now Playing to play it, or on the queue to add it as a track).
                        e.dataTransfer.setData(MIX_TRACK_DND_TYPE, f.id)
                        e.dataTransfer.setData(MIX_UPCOMING_ITEM_DND, item.id)
                      }}
                      onDragOver={(e) => { if (upDrag?.itemId === item.id) { e.preventDefault(); e.stopPropagation(); if (upOverId !== f.id) setUpOverId(f.id) } }}
                      onDrop={(e) => { if (upDrag?.itemId === item.id) { e.preventDefault(); e.stopPropagation(); if (upDrag.fromId !== f.id) onReorderUpcoming(item.id, upDrag.fromId, f.id) } setUpDrag(null); setUpOverId(null) }}
                      onDragEnd={() => { setUpDrag(null); setUpOverId(null) }}
                      className={`group flex items-center gap-2 py-0.5 text-[10px] text-gray-500 hover:text-gray-300 cursor-grab active:cursor-grabbing transition-colors ${
                        upDrag?.itemId === item.id && upOverId === f.id && upDrag.fromId !== f.id ? 'border-t border-accent' : 'border-t border-transparent'
                      } ${upDrag?.fromId === f.id ? 'opacity-40' : ''}`}
                      title="Double-click to play now · drag to reorder or onto Now Playing">
                      <svg className="w-2.5 h-2.5 text-gray-600 transition-opacity opacity-40 shrink-0 group-hover:opacity-70" viewBox="0 0 12 12" fill="currentColor"><circle cx="4" cy="3" r="1" /><circle cx="8" cy="3" r="1" /><circle cx="4" cy="6" r="1" /><circle cx="8" cy="6" r="1" /><circle cx="4" cy="9" r="1" /><circle cx="8" cy="9" r="1" /></svg>
                      <span className="w-4 text-right text-gray-600 tabular-nums text-[9px] shrink-0">{idx + 1}</span>
                      <span className="truncate">{f.trackTitle || f.fileName}</span>
                      {f.artist && <span className="truncate text-gray-600 max-w-[34%]">{f.artist}</span>}
                    </div>
                  ))}
                  {canShowMore && (
                    <button type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        const next = shown + 10
                        setShownCount((s) => ({ ...s, [item.id]: next }))
                        if (next > preview.tracks.length) onShowMore(item.id)
                      }}
                      className="mt-0.5 pl-4 text-[9px] text-gray-500 hover:text-accent transition-colors">
                      Show 10 more
                    </button>
                  )}
                </div>
              )
            })()}
          </div>
        )
      })}
    </>
  )
})
