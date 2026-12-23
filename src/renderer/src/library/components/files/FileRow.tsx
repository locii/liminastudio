import { Fragment, memo, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { LibraryFile, MfbMatch } from '../../types'
import { phaseColorForTag } from '../../types'
import { formatDuration, formatFileSize } from '../../../ui/format'
import { FILE_COLUMNS } from '../../lib/fileColumns'
import type { ColumnId, ColumnWidths } from '../../lib/fileColumns'
import { hourTagsForFile } from '../../lib/fileSort'
import { albumGuessPendingItalic, artistGuessPendingItalic, displayedAlbum, displayedArtist } from '../../lib/libraryTrackDisplay'
import { syncLibraryToMfb } from '../../lib/syncLibrary'
import { TrackThumb } from '../TrackThumb'
import { GripSpacer } from './GripSpacer'

/** Matches the h-9 below. The list needs it to work out which rows are in view. */
export const ROW_HEIGHT = 36

interface Props {
  file: LibraryFile
  widths: ColumnWidths
  selected: boolean
  multiSelected: boolean
  previewing: boolean
  /** Suggested match waiting to be applied. */
  pending: MfbMatch | undefined
  duplicate: boolean
  /** Its audio features are being estimated. */
  analyzing: boolean
  onClick: (file: LibraryFile, e: React.MouseEvent) => void
  onPreview: (file: LibraryFile, toggle: boolean) => void
  onContextMenu: (file: LibraryFile, e: React.MouseEvent) => void
  /** Null when the pointer leaves. */
  onHover: (file: LibraryFile | null, e: React.MouseEvent) => void
}

/** One file. Memoised, because the list re-renders on every scroll event: keep the callbacks stable. */
export const FileRow = memo(function FileRow(props: Props): JSX.Element {
  const { file, widths, selected, multiSelected, onClick, onPreview, onContextMenu, onHover } = props
  return (
    <div
      draggable
      onDragStart={(e) => { e.preventDefault(); window.electronAPI.startDrag(file.filePath) }}
      onClick={(e) => onClick(file, e)}
      onDoubleClick={() => onPreview(file, false)}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu(file, e) }}
      onMouseEnter={(e) => onHover(file, e)}
      onMouseMove={(e) => onHover(file, e)}
      onMouseLeave={(e) => onHover(null, e)}
      className={`group flex items-center h-9 px-3 text-left transition-colors border-b border-surface-border/50 cursor-grab active:cursor-grabbing select-none overflow-hidden ${
        multiSelected ? 'bg-accent/10 text-gray-200' : selected ? 'bg-accent/15 text-gray-200' : 'hover:bg-surface-hover text-gray-400'
      }`}
    >
      {FILE_COLUMNS.map((c, i) => (
        <Fragment key={c.id}>
          {i > 0 && <GripSpacer />}
          <div className={`flex items-center min-w-0 overflow-hidden shrink-0 text-[11px] ${CELL_CLASS[c.id] ?? 'tabular-nums text-gray-500'}`} style={{ width: widths[c.id] }}>
            <Cell id={c.id} {...props} />
          </div>
        </Fragment>
      ))}
    </div>
  )
})

const CELL_CLASS: Partial<Record<ColumnId, string>> = {
  name: 'gap-2',
  artist: 'text-gray-400',
  album: 'text-gray-400',
  hour: 'hour-cell gap-1 px-1 !overflow-x-auto !overflow-y-hidden',
  duration: 'tabular-nums',
  format: '!text-[10px] uppercase text-gray-500',
}

function Cell({ id, ...props }: Props & { id: ColumnId }): JSX.Element {
  const { file, pending } = props
  const af = file.audioFeatures
  switch (id) {
    case 'name': return <NameCell {...props} />
    case 'artist': return pending
      ? <span className="italic truncate text-accent">{(pending.artists ?? []).map((a) => a.name).join(', ')}</span>
      : <span className={`truncate ${artistGuessPendingItalic(file) ? 'italic' : ''}`}>{displayedArtist(file)}</span>
    case 'album': return pending
      ? <span className="italic truncate text-accent">{pending.album?.title}</span>
      : <span className={`truncate ${albumGuessPendingItalic(file) ? 'italic' : ''}`}>{displayedAlbum(file)}</span>
    case 'hour': return (
      <>
        {hourTagsForFile(file.tags).map((tag) => {
          const color = phaseColorForTag(tag) ?? '#4b5563'
          return (
            <span
              key={tag}
              className="shrink-0 rounded-lg px-1 py-px text-[9px] font-medium leading-tight whitespace-nowrap"
              style={{ backgroundColor: color + '28', color, border: `1px solid ${color}55` }}
            >
              {tag}
            </span>
          )
        })}
      </>
    )
    case 'intensity': return <>{formatScore(af?.intensity)}</>
    case 'affective': return <>{formatScore(af?.affective_intensity)}</>
    case 'activation': return <>{formatScore(af?.activation_intensity)}</>
    case 'spaciousness': return <>{formatScore(af?.spaciousness)}</>
    case 'tension': return <>{formatScore(af?.tension)}</>
    case 'energy': return <>{formatScore(af?.energy)}</>
    case 'valence': return <>{formatScore(af?.valence)}</>
    case 'danceability': return <>{formatScore(af?.danceability)}</>
    case 'duration': return <>{formatDuration(file.duration)}</>
    case 'format': return <>{file.format}</>
    case 'size': return <>{formatFileSize(file.fileSize)}</>
    case 'added': return <span title={formatDateAddedFull(file.dateAdded)}>{formatDateAdded(file.dateAdded)}</span>
  }
}

function NameCell({ file, pending, duplicate, analyzing, previewing, onPreview }: Props): JSX.Element {
  const [justQueued, setJustQueued] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          useLibraryStore.getState().addQueueTrack(file.id)
          setJustQueued(true)
          setTimeout(() => setJustQueued(false), 1200)
        }}
        title="Add to queue"
        className={`shrink-0 w-4 h-4 flex items-center justify-center rounded transition-colors opacity-0 group-hover:opacity-100 ${justQueued ? 'text-accent' : 'text-gray-500 hover:text-accent'}`}
      >
        <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d={justQueued ? 'M2 6l3 3 5-5' : 'M6 2v8M2 6h8'} />
        </svg>
      </button>
      <TrackThumb albumImageUrl={file.albumImageUrl} isPreviewing={previewing} onToggle={() => onPreview(file, true)} />
      <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-hidden">
        <span className="text-[11px] truncate shrink min-w-0">
          {file.trackTitle || file.fileName}
        </span>
        {analyzing ? (
          <span className="shrink-0 text-[10px] text-accent animate-pulse" title="Estimating audio features…">≈…</span>
        ) : file.audioFeaturesEstimated ? (
          <span className="shrink-0 text-[10px] text-accent/70" title="Audio features estimated locally (not in the MFB catalogue)">≈</span>
        ) : null}
        {file.bandcampUrl && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); window.open(file.bandcampUrl!) }}
            className="shrink-0 inline-flex items-center px-1.5 py-px text-[9px] font-medium rounded border transition-colors text-[#1da0c3] border-[#1da0c3]/40 bg-[#1da0c3]/10 hover:bg-[#1da0c3]/20 leading-tight"
          >
            Buy at Bandcamp
          </button>
        )}
        {file.beatportUrl && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); window.open(file.beatportUrl!) }}
            className="shrink-0 inline-flex items-center px-1.5 py-px text-[9px] font-medium rounded border transition-colors text-[#97f04f] border-[#97f04f]/40 bg-[#97f04f]/10 hover:bg-[#97f04f]/20 leading-tight"
          >
            Buy at Beatport
          </button>
        )}

      </div>
      {pending && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); useLibraryStore.getState().applyPendingMatch(file.id); syncLibraryToMfb() }}
          className="shrink-0 inline-flex justify-center items-center w-[46px] py-px text-[9px] font-medium rounded bg-accent/20 text-accent leading-tight hover:bg-accent/40 transition-colors"
          title="Click to apply MFB match"
        >
          <span className="group-hover:hidden">pending</span>
          <span className="hidden group-hover:inline">apply</span>
        </button>
      )}
      {!pending && duplicate && (
        <span className="shrink-0 inline-flex justify-center items-center w-[46px] py-px text-[9px] font-medium rounded bg-yellow-500/15 text-yellow-400/80 leading-tight border border-yellow-500/20">
          dupe
        </span>
      )}
    </>
  )
}

function formatScore(v: number | null | undefined): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : '—'
}

// Compact "date added" for the column: relative for the last week, else a
// short date. Full ISO date is exposed via the cell's title attribute.
function formatDateAdded(iso: string): string {
  const t = Date.parse(iso)
  if (!t) return '—'
  const now = Date.now()
  const days = Math.floor((now - t) / 86_400_000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days}d ago`
  const d = new Date(t)
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  return d.toLocaleDateString(undefined, sameYear
    ? { day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', year: '2-digit' })
}

function formatDateAddedFull(iso: string): string {
  const t = Date.parse(iso)
  if (!t) return 'Date added unknown'
  return `Added ${new Date(t).toLocaleString()}`
}
