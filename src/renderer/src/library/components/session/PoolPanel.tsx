import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { LibraryFile } from '../../types'
import { CloseButton } from '../../../ui/CloseButton'
import { useSessionAccess } from '../../hooks/useSessionAccess'
import { feelScore } from '../../lib/mixSelection'
import { MIX_TAG_DND_TYPE } from '../../lib/sessionDrag'
import { addPlaylistToQueue } from '../../lib/sessionQueue'
import { FeelEq } from './FeelEq'
import { PoolList } from './PoolList'
import { LockIcon } from './ProUpsell'
import { TagPicker } from './TagPicker'

interface Props {
  /** Tracks that match the chosen tags. */
  pool: LibraryFile[]
  /** Track open in the cue editor. */
  selectedId: string | null
  onSelect: (id: string) => void
  onPreview: (fileId: string | null, queue: string[]) => void
  onUpsell: () => void
}

/** Right-hand side of Session Mode: choose what's available, then queue it. */
export function PoolPanel({ pool, selectedId, onSelect, onPreview, onUpsell }: Props): JSX.Element {
  const { isPro } = useSessionAccess()
  const mixTags = useLibraryStore((s) => s.mixTags)
  const mixMatchMode = useLibraryStore((s) => s.mixMatchMode)
  const mixFeatureTargets = useLibraryStore((s) => s.mixFeatureTargets)
  const addMixTag = useLibraryStore((s) => s.addMixTag)
  const removeMixTag = useLibraryStore((s) => s.removeMixTag)
  const clearMixTags = useLibraryStore((s) => s.clearMixTags)
  const setMixMatchMode = useLibraryStore((s) => s.setMixMatchMode)
  const addQueueTags = useLibraryStore((s) => s.addQueueTags)
  const addQueueTrack = useLibraryStore((s) => s.addQueueTrack)
  const playlists = useLibraryStore((s) => s.playlists)
  const previewFileId = useLibraryStore((s) => s.previewFileId)
  const selectedFileId = useLibraryStore((s) => s.selectedFileId)
  const selectFile = useLibraryStore((s) => s.selectFile)
  const poolSize = pool.length
  const featureTargetEntries = useMemo(() => Object.entries(mixFeatureTargets), [mixFeatureTargets])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [featOpen, setFeatOpen] = useState(false)

  const [poolQuery, setPoolQuery] = useState('')
  const filteredPool = useMemo(() => {
    const q = poolQuery.trim().toLowerCase()
    if (!q) return pool
    return pool.filter((f) => (f.trackTitle || f.fileName).toLowerCase().includes(q) || f.artist.toLowerCase().includes(q))
  }, [pool, poolQuery])
  const [visibleCount, setVisibleCount] = useState(80)
  useEffect(() => { setVisibleCount(80) }, [poolQuery, mixTags])
  // Score each track by the Feel-EQ boost/cut weights, normalise to a 0–1 bar,
  // and sort best-fit first so the EQ's effect on the pool is visible live.
  const poolScored = useMemo(() => {
    const weights = featureTargetEntries
    if (weights.length === 0) return filteredPool.map((f) => ({ file: f, feel: null as number | null }))
    const raw = filteredPool.map((f) => ({ file: f, s: feelScore(f, weights), has: !!f.audioFeatures }))
    let min = Infinity, max = -Infinity
    for (const r of raw) { if (r.s < min) min = r.s; if (r.s > max) max = r.s }
    const range = max - min || 1
    raw.sort((a, b) => b.s - a.s)
    return raw.map((r) => ({ file: r.file, feel: r.has ? (r.s - min) / range : null }))
  }, [filteredPool, featureTargetEntries])
  const visiblePool = useMemo(() => poolScored.slice(0, visibleCount), [poolScored, visibleCount])
  // Preview queue = the full filtered pool, so preview next/random stays in the pool.
  const poolIds = useMemo(() => poolScored.map((p) => p.file.id), [poolScored])
  const onPoolScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 240) setVisibleCount((c) => (c < filteredPool.length ? c + 80 : c))
  }, [filteredPool.length])

  const [dragOver, setDragOver] = useState(false)
  const onTagDrop = useCallback((e: React.DragEvent): void => {
    e.preventDefault(); setDragOver(false)
    const tag = e.dataTransfer.getData(MIX_TAG_DND_TYPE) || e.dataTransfer.getData('text/plain')
    if (tag) addMixTag(tag)
  }, [addMixTag])

  const [playlistId, setPlaylistId] = useState<number | ''>('')
  const [addingPlaylist, setAddingPlaylist] = useState(false)
  const addPlaylist = async (): Promise<void> => {
    if (playlistId === '') return
    setAddingPlaylist(true)
    try { await addPlaylistToQueue(playlistId) } catch { /* offline: nothing to add */ } finally { setAddingPlaylist(false) }
  }

  return (
    <div className="flex flex-col min-h-0 border-l w-96 shrink-0 border-surface-border bg-surface-panel">
      {/* Tag + feel + playlist controls */}
      <div data-tour="session-tags" className="px-3 py-3 border-b shrink-0 border-surface-border">
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onTagDrop}
          className={`rounded-lg border border-dashed px-3 py-2 transition-colors ${dragOver ? 'border-accent bg-accent/10' : 'border-surface-border bg-surface-panel/40'}`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {mixTags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-accent/15 border border-accent/30 text-[11px] text-accent">
                {tag}
                <button type="button" onClick={() => removeMixTag(tag)} className="opacity-60 hover:opacity-100" aria-label={`Remove ${tag}`}>
                  <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2 2l6 6M8 2l-6 6" /></svg>
                </button>
              </span>
            ))}
            <button type="button" onClick={() => setPickerOpen((v) => !v)}
              className="inline-flex items-center gap-1 pl-2 pr-2.5 py-1 rounded-full border border-dashed border-surface-border text-[11px] text-gray-400 hover:text-gray-200 hover:border-gray-500 transition-colors"
              title={pickerOpen ? 'Close tag panel' : 'Filter the pool by tags'}>
              <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">{pickerOpen ? <path d="M2 2l6 6M8 2l-6 6" /> : <path d="M5 1v8M1 5h8" />}</svg>
              {pickerOpen ? 'Close tags' : 'Add tag'}
            </button>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-x-3 gap-y-1.5 mt-2">
          <button type="button" onClick={() => setFeatOpen((v) => !v)}
            className={`text-[10px] transition-colors inline-flex items-center gap-1 ${featureTargetEntries.length > 0 ? 'text-accent' : 'text-gray-400 hover:text-gray-200'}`}>
            <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2.5 1v8M5 1v8M7.5 1v8" /></svg>
            Feel EQ{featureTargetEntries.length > 0 ? ` · ${featureTargetEntries.length}` : ''}
          </button>
          <div className="flex items-center gap-1 text-[10px]">
            {(['any', 'all'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMixMatchMode(m)}
                className={`px-1.5 py-0.5 rounded transition-colors ${mixMatchMode === m ? 'text-accent bg-accent/10' : 'text-gray-500 hover:text-gray-400'}`}>
                {m === 'any' ? 'Any' : 'All'}
              </button>
            ))}
          </div>
          {(mixTags.length > 0 || featureTargetEntries.length > 0) && (
            <div className="flex items-center gap-3 ml-auto">
              {mixTags.length > 0 && <button type="button" onClick={() => clearMixTags()} className="text-[10px] text-gray-500 hover:text-gray-400 transition-colors">Clear</button>}
              <button type="button" onClick={() => addQueueTags(mixTags, mixMatchMode, mixFeatureTargets)}
                className="text-[10px] px-2.5 py-1 rounded border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors disabled:opacity-40 shrink-0"
                title="Add these tags + the current Feel EQ to Up Next as a generator">
                
                Add to queue
              </button>
            </div>
          )}
        </div>

        {pickerOpen && <TagPicker onClose={() => setPickerOpen(false)} />}

        {featOpen && <FeelEq />}

        {/* Playlist → queue (Pro) */}
        {isPro ? (
          playlists.length > 0 && (
          <div className="flex items-center gap-2 mt-2">
            <select value={playlistId} onChange={(e) => setPlaylistId(e.target.value === '' ? '' : Number(e.target.value))}
              className="flex-1 min-w-0 bg-surface-panel border border-surface-border rounded px-2 py-1 text-[11px] text-gray-300 outline-none">
              <option value="">Add a playlist…</option>
              {playlists.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
            <button type="button" disabled={playlistId === '' || addingPlaylist} onClick={() => void addPlaylist()}
              className="text-[10px] px-2.5 py-1 rounded border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors disabled:opacity-40 shrink-0">
              {addingPlaylist ? 'Adding…' : 'Add to queue'}
            </button>
          </div>
          )
        ) : (
          /* Free tier: locked "Add a playlist" — disabled look, opens the Pro upsell. */
          <div className="flex items-center gap-2 mt-2">
            <button type="button" onClick={() => onUpsell()} title="Adding a playlist is a Pro feature"
              className="flex-1 min-w-0 flex items-center justify-between gap-2 bg-surface-panel border border-surface-border rounded px-2 py-1 text-[11px] text-gray-500 opacity-70 hover:opacity-100 hover:text-accent hover:border-accent/50 transition-colors">
              <span className="truncate">Add a playlist…</span>
              <LockIcon />
            </button>
            <span className="text-[10px] px-2.5 py-1 rounded border border-surface-border text-gray-600 shrink-0 cursor-default select-none">Add to queue</span>
          </div>
        )}
      </div>

      {/* Available pool */}
      <div className="flex items-center justify-between px-4 pt-3 pb-1.5 shrink-0">
        <span className="text-[9px] uppercase tracking-widest text-gray-500">Available <span className="tracking-normal text-gray-600 normal-case">· {filteredPool.length}{featureTargetEntries.length > 0 ? ' · sorted by feel' : ''}</span></span>
      </div>
      <div className="flex items-center gap-1.5 mx-3 mb-2 px-2 py-1 rounded border border-surface-border bg-surface-panel/40 shrink-0">
        <svg className="w-3 h-3 text-gray-500 shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="5" cy="5" r="3.5" /><path d="M8 8l2.5 2.5" /></svg>
        <input type="text" value={poolQuery} onChange={(e) => setPoolQuery(e.target.value)} placeholder="Search tracks…"
          className="flex-1 min-w-0 bg-transparent text-[11px] text-gray-300 placeholder-gray-700 outline-none" />
        {poolQuery && <CloseButton onClick={() => setPoolQuery('')} label="Clear search" size="w-3 h-3" />}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto" onScroll={onPoolScroll}>
        {filteredPool.length === 0 ? (
          <p className="px-4 py-6 text-[11px] text-gray-500 text-center">{poolSize === 0 ? 'No tracks match these tags.' : `No tracks match “${poolQuery}”.`}</p>
        ) : (
          <PoolList items={visiblePool} selectedId={selectedId} infoId={selectedFileId} previewFileId={previewFileId} onAdd={addQueueTrack} onSelect={onSelect} onInfo={selectFile} onPreview={onPreview} poolIds={poolIds} />
        )}
      </div>
    </div>
  )
}
