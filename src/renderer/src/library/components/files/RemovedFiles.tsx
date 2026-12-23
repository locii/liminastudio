import { useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import { PlayPauseIcon } from '../../../ui/PlayPauseIcon'

/** Files removed from the library, which can be restored. `q` is trimmed and lower case. */
export function RemovedFiles({ q }: { q: string }): JSX.Element {
  const removedFiles = useLibraryStore((s) => s.removedFiles)
  const restoreFile = useLibraryStore((s) => s.restoreFile)
  const previewFileId = useLibraryStore((s) => s.previewFileId)
  const setPreview = useLibraryStore((s) => s.setPreview)
  const [removedSort, setRemovedSort] = useState<'name' | 'artist' | 'file'>('name')
  const [removedSortDir, setRemovedSortDir] = useState<'asc' | 'desc'>('asc')

  const filteredRemoved = (q
    ? removedFiles.filter((f) =>
        f.fileName.toLowerCase().includes(q) ||
        f.trackTitle.toLowerCase().includes(q) ||
        f.artist.toLowerCase().includes(q)
      )
    : removedFiles
  ).slice().sort((a, b) => {
    let va = '', vb = ''
    if (removedSort === 'name') { va = (a.trackTitle || a.fileName).toLowerCase(); vb = (b.trackTitle || b.fileName).toLowerCase() }
    else if (removedSort === 'artist') { va = a.artist.toLowerCase(); vb = b.artist.toLowerCase() }
    else { va = a.fileName.toLowerCase(); vb = b.fileName.toLowerCase() }
    const cmp = va.localeCompare(vb)
    return removedSortDir === 'asc' ? cmp : -cmp
  })

  function toggleRemovedSort(col: typeof removedSort): void {
    if (removedSort === col) { setRemovedSortDir((d) => d === 'asc' ? 'desc' : 'asc') }
    else { setRemovedSort(col); setRemovedSortDir('asc') }
  }

  return (
    <>
      <div className="flex items-center px-3 h-7 border-b border-surface-border text-[10px] uppercase tracking-wider select-none shrink-0">
        <button type="button" onClick={() => toggleRemovedSort('name')} className={`flex items-center gap-0.5 flex-1 min-w-0 transition-colors ${removedSort === 'name' ? 'text-gray-300' : 'text-gray-500 hover:text-gray-400'}`}>
          Name <SortArrow active={removedSort === 'name'} dir={removedSortDir} />
        </button>
        <button type="button" onClick={() => toggleRemovedSort('artist')} className={`flex items-center gap-0.5 w-[120px] shrink-0 transition-colors ${removedSort === 'artist' ? 'text-gray-300' : 'text-gray-500 hover:text-gray-400'}`}>
          Artist <SortArrow active={removedSort === 'artist'} dir={removedSortDir} />
        </button>
        <button type="button" onClick={() => toggleRemovedSort('file')} className={`flex items-center gap-0.5 w-[120px] shrink-0 transition-colors ${removedSort === 'file' ? 'text-gray-300' : 'text-gray-500 hover:text-gray-400'}`}>
          Filename <SortArrow active={removedSort === 'file'} dir={removedSortDir} />
        </button>
        <div className="w-14 shrink-0" />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {filteredRemoved.length === 0 ? (
          <p className="px-4 py-4 text-[11px] text-gray-500">{q ? 'No results' : 'No removed files'}</p>
        ) : (
          filteredRemoved.map((f) => {
            const isPreviewing = previewFileId === f.id
            return (
              <div key={f.id} className="flex items-center gap-2 px-3 border-b border-surface-border/50 group h-9">
                <button
                  type="button"
                  onClick={() => isPreviewing ? setPreview(null, []) : setPreview(f.id, filteredRemoved.map((r) => r.id))}
                  className={`shrink-0 w-4 h-4 flex items-center justify-center rounded-full border transition-colors ${isPreviewing ? 'opacity-100 border-accent text-accent' : 'text-gray-500 border-gray-600 opacity-0 hover:border-accent hover:text-accent group-hover:opacity-100'}`}
                  title={isPreviewing ? 'Stop preview' : 'Preview'}
                >
                  <PlayPauseIcon playing={isPreviewing} />
                </button>
                <span className="flex-1 min-w-0 text-[11px] text-gray-500 truncate">{f.trackTitle || f.fileName}</span>
                <span className="text-[10px] text-gray-500 truncate shrink-0 w-[120px]">{f.artist}</span>
                <span className="text-[10px] text-gray-500 truncate shrink-0 w-[120px]">{f.fileName}</span>
                <button
                  type="button"
                  onClick={() => restoreFile(f.id)}
                  className="shrink-0 px-2 py-px text-[9px] font-medium rounded border border-surface-border text-gray-500 hover:text-gray-200 hover:border-gray-500 transition-colors opacity-0 group-hover:opacity-100"
                >
                  Restore
                </button>
              </div>
            )
          })
        )}
      </div>
    </>
  )
}

function SortArrow({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }): JSX.Element {
  return (
    <svg className={`w-2.5 h-2.5 shrink-0 ml-0.5 ${active ? '' : 'opacity-25'}`} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {dir === 'asc' || !active ? <path d="M2 7l3-4 3 4" /> : <path d="M2 3l3 4 3-4" />}
    </svg>
  )
}
