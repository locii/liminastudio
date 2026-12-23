import { useEffect } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { LibraryFile } from '../../types'
import { analyzeFileFeatures, analyzingFeatureIds } from '../../lib/featureScan'
import { addLibraryFileToMix } from '../../../mix/utils/addLibraryFileToMix'

interface Props {
  /** The row that was right-clicked. */
  file: LibraryFile
  /** The files to act on: the selection if the row is part of it, else just the row. */
  ids: string[]
  x: number
  y: number
  onClose: () => void
  /** Confirms something was added; the Library has no toasts. */
  onAdded: (message: string) => void
  onRemoved: () => void
}

/** Right-click menu of the file list. */
export function FileContextMenu({ file, ids, x, y, onClose, onAdded, onRemoved }: Props): JSX.Element {
  useEffect(() => {
    window.addEventListener('mousedown', onClose)
    window.addEventListener('keydown', onClose)
    return () => {
      window.removeEventListener('mousedown', onClose)
      window.removeEventListener('keydown', onClose)
    }
  }, [onClose])

  const many = ids.length > 1
  const what = many ? `${ids.length} tracks` : `“${file.trackTitle || file.fileName}”`
  const analyzing = analyzingFeatureIds.has(file.id)

  const addToMix = async (): Promise<void> => {
    const byId = new Map(useLibraryStore.getState().files.map((f) => [f.id, f]))
    for (const id of ids) {
      const f = byId.get(id)
      if (f) await addLibraryFileToMix(f, { silent: true })
    }
    onAdded(`Added ${what} to Mix`)
  }
  const addToSession = (): void => {
    for (const id of ids) useLibraryStore.getState().addQueueTrack(id)
    onAdded(`Added ${what} to Session`)
  }
  const remove = (): void => {
    const st = useLibraryStore.getState()
    if (many) st.removeFiles(ids)
    else st.removeFile(file.id)
    onRemoved()
  }

  const item = (label: string, action: () => void, { danger = false, disabled = false } = {}): JSX.Element => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => { onClose(); action() }}
      className={`w-full text-left px-3 py-1.5 hover:bg-surface-hover transition-colors disabled:opacity-50 ${danger ? 'text-red-400' : 'text-gray-300'}`}
    >
      {label}
    </button>
  )

  return (
    <div
      className="fixed z-50 min-w-[160px] rounded border border-surface-border bg-surface-panel shadow-lg py-1 text-[11px]"
      style={{ left: x, top: y }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {item(many ? `Add ${ids.length} to Mix` : 'Add to Mix', () => void addToMix())}
      {item(many ? `Add ${ids.length} to Session` : 'Add to Session', addToSession)}
      <div className="h-px mx-2 my-1 bg-surface-border" />
      {!many && (
        <>
          {item('Copy', () => window.electronAPI.copyFile(file.filePath))}
          {item('Show in Folder', () => window.electronAPI.showInFolder(file.filePath))}
          {/* Only for files without real features from Music for Breathwork. */}
          {(!file.audioFeatures || file.audioFeaturesEstimated) && item(
            analyzing ? 'Estimating audio features…' : file.audioFeaturesEstimated ? 'Re-estimate audio features' : 'Estimate audio features',
            () => void analyzeFileFeatures(file.id),
            { disabled: analyzing },
          )}
          <div className="h-px mx-2 my-1 bg-surface-border" />
        </>
      )}
      {item(many ? `Remove ${ids.length} files from Library` : 'Remove from Library', remove, { danger: true })}
    </div>
  )
}
