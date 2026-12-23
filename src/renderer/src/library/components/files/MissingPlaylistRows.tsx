import { Fragment } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { MfbPlaylistTrack } from '../../types'
import { mfbTrackUrl } from '../../types'
import { FILE_COLUMNS } from '../../lib/fileColumns'
import type { ColumnWidths } from '../../lib/fileColumns'
import { GripSpacer } from './GripSpacer'

/** Tracks of the open playlist that aren't in the library. */
export function MissingPlaylistRows({ tracks, widths }: { tracks: MfbPlaylistTrack[]; widths: ColumnWidths }): JSX.Element {
  const selectedMissingTrackId = useLibraryStore((s) => s.selectedMissingTrackId)
  const selectMissingTrack = useLibraryStore((s) => s.selectMissingTrack)
  return (
    <>
      <div className="flex items-center h-6 gap-2 px-3 border-t border-b select-none border-surface-border bg-surface-panel/50">
        <span className="text-[10px] uppercase tracking-wider text-gray-500">Not in library</span>
        <span className="text-[10px] text-gray-500 tabular-nums">{tracks.length}</span>
      </div>
      {tracks.map((track) => (
        <div
          key={track.id}
          onClick={() => selectMissingTrack(selectedMissingTrackId === track.id ? null : track.id)}
          className={`group flex items-center h-9 px-3 border-b cursor-pointer select-none border-surface-border/50 transition-colors overflow-hidden ${
            selectedMissingTrackId === track.id
              ? 'bg-accent/10 opacity-100'
              : 'opacity-100 hover:opacity-80 hover:bg-surface-hover'
          }`}
        >
          <div className="flex items-center gap-2 flex-1 min-w-[120px] basis-[6rem]">
            {track.album_image_url ? (
              <img src={track.album_image_url} alt="" className="object-cover w-4 h-4 rounded opacity-60 shrink-0" />
            ) : (
              <div className="flex items-center justify-center w-4 h-4 text-gray-500 border border-gray-700 rounded-full shrink-0">
                <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="currentColor">
                  <path d="M2 1.5l7 3.5-7 3.5V1.5z" />
                </svg>
              </div>
            )}
            <span className="text-[11px] truncate min-w-0 flex-1 text-gray-400">{track.title}</span>
          </div>
          {FILE_COLUMNS.slice(1).map((c) => (
            <Fragment key={c.id}>
              <GripSpacer />
              <span className={`text-[11px] truncate shrink-0 min-w-0 text-gray-500 ${c.id === 'size' ? 'flex justify-end' : ''}`} style={{ width: widths[c.id] }}>
                {c.id === 'artist' && track.artist}
                {c.id === 'size' && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); window.open(mfbTrackUrl(track.id, track.title)) }}
                    title="View on Music for Breathwork"
                    className="flex items-center justify-center w-4 h-4 text-gray-500 transition-all opacity-0 group-hover:opacity-100 hover:text-accent"
                  >
                    <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5.5 2.5H3A1.5 1.5 0 0 0 1.5 4v5A1.5 1.5 0 0 0 3 10.5h5A1.5 1.5 0 0 0 9.5 9V6.5M7 1.5H10.5V5M10.5 1.5L5.5 6.5" />
                    </svg>
                  </button>
                )}
              </span>
            </Fragment>
          ))}
        </div>
      ))}
    </>
  )
}
