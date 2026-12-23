import { memo, useState } from 'react'
import type { LibraryFile } from '../../types'
import { MIX_TRACK_DND_TYPE } from '../../lib/sessionDrag'
import { PreviewIconButton } from './PreviewIconButton'

// --- Available pool list ---------------------------------------------------
export const PoolList = memo(function PoolList({ items, selectedId, infoId, previewFileId, onAdd, onSelect, onInfo, onPreview, poolIds }: {
  items: { file: LibraryFile; feel: number | null }[]
  selectedId: string | null
  infoId: string | null
  previewFileId: string | null
  onAdd: (fileId: string) => void
  onSelect: (id: string) => void
  onInfo: (id: string | null) => void
  onPreview: (fileId: string | null, queue: string[]) => void
  poolIds: string[]
}): JSX.Element {
  const [queuedIds, setQueuedIds] = useState<Set<string>>(new Set())
  return (
    <>
      {items.map(({ file: f, feel }) => {
        const isPreviewing = previewFileId === f.id
        const isInfo = infoId === f.id
        const justQueued = queuedIds.has(f.id)
        return (
        <div key={f.id} draggable
          onDoubleClick={() => onAdd(f.id)}
          onDragStart={(e) => { e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData(MIX_TRACK_DND_TYPE, f.id) }}
          className={`group flex items-center gap-2 px-3 py-1.5 text-[11px] transition-colors ${selectedId === f.id || isInfo ? 'bg-accent/10 text-gray-200' : 'text-gray-400 hover:bg-surface-hover'}`}
          title="Double-click to add to queue">
          <button type="button" onClick={(e) => {
            e.stopPropagation()
            onAdd(f.id)
            setQueuedIds((prev) => new Set(prev).add(f.id))
            setTimeout(() => setQueuedIds((prev) => { const next = new Set(prev); next.delete(f.id); return next }), 1200)
          }}
            className={`flex items-center justify-center w-4 h-4 transition-colors rounded shrink-0 ${justQueued ? 'text-accent' : 'text-gray-500 hover:text-accent hover:bg-accent/10'}`} title="Add to queue">
            {justQueued ? (
              <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 5.5l2.5 2.5 4.5-5" /></svg>
            ) : (
              <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M5 1v8M1 5h8" /></svg>
            )}
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); isPreviewing ? onPreview(null, []) : onPreview(f.id, poolIds) }}
            className={`flex items-center justify-center w-4 h-4 rounded-full border transition-colors shrink-0 ${isPreviewing ? 'opacity-100 border-accent text-accent' : 'text-gray-500 border-gray-600 opacity-0 group-hover:opacity-100 hover:border-accent hover:text-accent'}`}
            title={isPreviewing ? 'Stop preview' : 'Preview track'}>
            {isPreviewing ? (
              <svg className="w-2 h-2" viewBox="0 0 10 10" fill="currentColor"><rect x="1.5" y="1" width="2.5" height="8" rx="0.5" /><rect x="6" y="1" width="2.5" height="8" rx="0.5" /></svg>
            ) : (
              <svg className="w-2 h-2" viewBox="0 0 10 10" fill="currentColor"><path d="M2 1.5l7 3.5-7 3.5V1.5z" /></svg>
            )}
          </button>
          <span className="flex-1 truncate">{f.trackTitle || f.fileName}</span>
          {feel != null && (
            <span className="flex items-center gap-1 shrink-0" title={`Feel match ${Math.round(feel * 100)}%`}>
              <span className="w-8 h-1 overflow-hidden rounded bg-surface-border">
                <span className="block h-full bg-accent" style={{ width: `${feel * 100}%` }} />
              </span>
              <span className="w-6 text-right text-[9px] tabular-nums text-gray-500">{Math.round(feel * 100)}%</span>
            </span>
          )}
          {feel == null && f.artist && <span className="truncate text-gray-500 max-w-[34%]">{f.artist}</span>}
          <button type="button" onClick={(e) => { e.stopPropagation(); onInfo(isInfo ? null : f.id) }}
            className={`flex items-center justify-center w-4 h-4 rounded-full border transition-all shrink-0 ${isInfo ? 'opacity-100 border-accent text-accent' : 'text-gray-500 border-transparent opacity-0 group-hover:opacity-100 hover:text-accent'}`}
            title={isInfo ? 'Hide track details' : 'Show track details'}>
            <svg className="w-2.5 h-2.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="5" /><path d="M6 5.2v3" /><circle cx="6" cy="3.4" r="0.5" fill="currentColor" stroke="none" /></svg>
          </button>
          <PreviewIconButton onClick={(e) => { e.stopPropagation(); onSelect(f.id) }} />
        </div>
        )
      })}
    </>
  )
})
