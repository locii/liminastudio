import { useMemo } from 'react'
import { useLibraryStore } from '../library/store/libraryStore'
import type { MixQueueItem, SavedMix } from '../library/store/libraryStore'
import { TrackThumb } from '../library/components/TrackThumb'
import { formatSeconds } from '../ui/format'
import { OpenInMixBtn } from './OpenInMixBtn'

/** A session template or system preset: its queue, and where to open it. */
export function TemplateDetail({
  mix, opening, onOpenInMix, onOpenInSession, onDelete, onCancelOpen,
}: {
  mix: SavedMix & { _system?: boolean }
  opening: boolean
  onOpenInMix: () => void
  onOpenInSession: () => void
  onDelete: () => void
  onCancelOpen: () => void
}): JSX.Element {
  const files = useLibraryStore((s) => s.files)
  const previewFileId = useLibraryStore((s) => s.previewFileId)
  const setPreview = useLibraryStore((s) => s.setPreview)
  const selectFile = useLibraryStore((s) => s.selectFile)
  const selectedFileId = useLibraryStore((s) => s.selectedFileId)
  const fileById = useMemo(() => new Map(files.map((f) => [f.id, f])), [files])

  // Build a preview queue from all resolved track items
  const previewQueue = useMemo(() =>
    mix.queue
      .filter((item): item is Extract<MixQueueItem, { kind: 'track' }> => item.kind === 'track')
      .map((item) => item.fileId)
      .filter((id) => fileById.has(id)),
    [mix.queue, fileById])

  const trackCount = mix.queue.filter((q) => q.kind === 'track').length
  const genCount = mix.queue.filter((q) => q.kind === 'tags').length

  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b shrink-0 border-surface-border bg-surface-panel">
        <div className="flex flex-col flex-1 min-w-0">
          <h2 className="text-[12px] font-semibold text-gray-200 truncate">{mix.name}</h2>
          <div className="flex items-center gap-3 mt-0.5">
            <span className="text-[10px] text-gray-500 tabular-nums">
              {mix.queue.length} item{mix.queue.length !== 1 ? 's' : ''}
              {trackCount > 0 && ` · ${trackCount} track${trackCount !== 1 ? 's' : ''}`}
              {genCount > 0 && ` · ${genCount} generator${genCount !== 1 ? 's' : ''}`}
            </span>
            <span className="text-[10px] text-gray-500 tabular-nums">{Math.round(mix.mixFadeMs / 1000)}s xfade</span>
            {mix._system && <span className="text-[10px] text-gray-500">System preset</span>}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={onOpenInSession}
            className="px-2.5 py-1 text-[10px] text-gray-300 border border-surface-border rounded hover:border-accent/50 hover:text-white transition-colors">
            Load in Session
          </button>
          <OpenInMixBtn opening={opening} onOpen={onOpenInMix} onCancel={onCancelOpen} />
          {!mix._system && (
            <button type="button" title="Delete template" aria-label="Delete template"
              onClick={async () => {
                if (await window.electronAPI.confirm({ message: `Delete the template "${mix.name}"?`, detail: "This can't be undone." })) onDelete()
              }}
              className="ml-1 text-gray-500 transition-colors hover:text-red-400">
              <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M2 3h8M4.5 3V2h3v1M4 3v6M6 3v6M8 3v6M3 3l.5 7h5l.5-7" /></svg>
            </button>
          )}
        </div>
      </div>

      {/* Column headers */}
      <div className="flex items-center gap-2 px-3 h-7 border-b shrink-0 border-surface-border bg-surface-panel text-[10px] uppercase tracking-wider text-gray-500 select-none">
        <span className="w-5 text-center shrink-0">#</span>
        <span className="w-5 shrink-0" />
        <span className="flex-1 min-w-0">Track / Generator</span>
        <span className="w-12 text-right shrink-0">Duration</span>
      </div>

      {/* Rows */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {mix.queue.length === 0 ? (
          <p className="px-4 py-6 text-[11px] text-gray-500 text-center">Empty queue.</p>
        ) : mix.queue.map((item, i) => {
          if (item.kind === 'track') {
            const f = fileById.get(item.fileId)
            const isPreviewing = f != null && previewFileId === f.id
            return (
              <div key={item.id ?? i}
                onClick={() => { if (f) selectFile(f.id) }}
                className={`flex items-center gap-2 px-3 transition-colors border-b group cursor-pointer border-surface-border/50 hover:bg-surface-hover ${f && selectedFileId === f.id ? 'bg-surface-hover' : ''}`}
                style={{ minHeight: 36 }}>
                <span className="w-5 shrink-0 text-center text-[10px] text-gray-500 tabular-nums">{i + 1}</span>
                <TrackThumb
                  albumImageUrl={f?.albumImageUrl}
                  isPreviewing={isPreviewing}
                  canPreview={f != null}
                  onToggle={() => {
                    if (isPreviewing) setPreview(null, [])
                    else if (f) setPreview(f.id, previewQueue)
                  }}
                />
                <div className="flex flex-col flex-1 min-w-0 py-1.5">
                  <span className="text-[11px] text-gray-200 truncate leading-tight">
                    {f ? (f.trackTitle || f.fileName) : <span className="italic text-gray-500">Unknown track</span>}
                  </span>
                  {f?.artist && <span className="text-[10px] text-gray-500 truncate leading-tight">{f.artist}</span>}
                </div>
                <span className="w-12 text-right text-[10px] text-gray-500 tabular-nums shrink-0">
                  {f?.duration ? formatSeconds(f.duration) : '—'}
                </span>
              </div>
            )
          }
          // Tag generator
          return (
            <div key={item.id ?? i}
              className="flex items-center gap-2 px-3 border-b group border-surface-border/50 hover:bg-surface-hover"
              style={{ minHeight: 36 }}>
              <span className="w-5 shrink-0 text-center text-[10px] text-gray-500 tabular-nums">{i + 1}</span>
              {/* Tag icon placeholder */}
              <div className="flex items-center justify-center w-5 h-5 rounded shrink-0 bg-accent/10">
                <svg className="w-2.5 h-2.5 text-accent" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"><path d="M1 3h8M1 5.5h6M1 8h4" /></svg>
              </div>
              <div className="flex flex-col flex-1 min-w-0 py-1.5">
                <span className="text-[11px] text-accent truncate leading-tight">
                  [{item.tags.length > 0 ? item.tags.join(', ') : 'any tag'}]
                </span>
                <span className="text-[10px] text-gray-500 leading-tight">
                  {item.matchMode === 'all' ? 'match all' : 'match any'}
                  {item.durationMin != null && ` · ${item.durationMin}m`}
                </span>
              </div>
              <span className="w-12 text-right text-[10px] text-gray-500 tabular-nums shrink-0">
                {item.durationMin != null ? `${item.durationMin}m` : '—'}
              </span>
            </div>
          )
        })}
        {mix.mixTailTags && (
          <div className="px-3 py-2 text-[10px] text-gray-500">
            then: random from [{mix.mixTailTags.join(', ')}]
          </div>
        )}
      </div>
    </div>
  )
}
