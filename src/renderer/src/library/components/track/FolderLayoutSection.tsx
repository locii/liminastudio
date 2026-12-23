import { useLibraryStore } from '../../store/libraryStore'
import type { LibraryFile } from '../../types'
import { pathGuessUpdatesForApply } from '../../lib/libraryTrackDisplay'
import { SectionHeader } from './rows'

/** Artist and album guessed from the file's folders, offered until they are applied. */
export function FolderLayoutSection({ file, open, onToggle }: { file: LibraryFile; open: boolean; onToggle: () => void }): JSX.Element | null {
  const updateFile = useLibraryStore((s) => s.updateFile)
  const artist = file.artistPathGuess.trim()
  const album = file.albumPathGuess.trim()
  if (file.appliedPathGuess || (!artist && !album)) return null
  return (
    <div className="flex flex-col gap-2 p-3 border-b border-surface-border">
      <div className="flex justify-between items-center">
        <SectionHeader label="From folder layout" open={open} onToggle={onToggle} />
        {open && artist && album && (
          <button
            type="button"
            onClick={() => updateFile(file.id, {
              artistPathGuess: file.albumPathGuess,
              albumPathGuess: file.artistPathGuess,
            })}
            title="Swap artist / album"
            className="text-[10px] text-gray-500 hover:text-gray-300 transition-colors flex items-center gap-1 shrink-0 ml-2"
          >
            <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 4h10M8 1l3 3-3 3M11 8H1M4 5l-3 3 3 3" />
            </svg>
            Swap
          </button>
        )}
      </div>

      {open && (
        <>
          <div className="flex flex-col gap-1">
            {artist && (
              <div className="flex gap-2 justify-between items-baseline">
                <span className="text-[10px] text-gray-400 uppercase shrink-0 tracking-wider">Artist</span>
                <span className="text-[11px] text-gray-200 truncate italic" title={file.artistPathGuess}>
                  {artist}
                </span>
              </div>
            )}
            {album && (
              <div className="flex gap-2 justify-between items-baseline">
                <span className="text-[10px] text-gray-400 uppercase shrink-0 tracking-wider">Album</span>
                <span className="text-[11px] text-gray-200 truncate italic" title={file.albumPathGuess}>
                  {album}
                </span>
              </div>
            )}
          </div>
          {artist && album ? (
            <button
              type="button"
              onClick={() => updateFile(file.id, pathGuessUpdatesForApply(file))}
              className="w-full py-1.5 text-[11px] rounded border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
            >
              Apply folder names to track
            </button>
          ) : (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => updateFile(file.id, {
                  artist: artist || album,
                  appliedPathGuess: true,
                })}
                className="flex-1 py-1.5 text-[11px] rounded border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
              >
                Use as Artist
              </button>
              <button
                type="button"
                onClick={() => updateFile(file.id, {
                  album: artist || album,
                  appliedPathGuess: true,
                })}
                className="flex-1 py-1.5 text-[11px] rounded border border-surface-border text-gray-300 hover:bg-surface-hover transition-colors"
              >
                Use as Album
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
