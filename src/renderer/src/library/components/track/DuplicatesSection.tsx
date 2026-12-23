import { useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { LibraryFile } from '../../types'
import { formatFileSize } from '../../../ui/format'
import { PreviewButton } from '../../../ui/PreviewButton'
import { SectionHeader } from './rows'

/** Other files linked to the same online track, with ways to keep just one. */
export function DuplicatesSection({ file, duplicates, open, onToggle }: {
  file: LibraryFile
  duplicates: LibraryFile[]
  open: boolean
  onToggle: () => void
}): JSX.Element | null {
  const unlinkMfb = useLibraryStore((s) => s.unlinkMfb)
  const removeFile = useLibraryStore((s) => s.removeFile)
  const selectFile = useLibraryStore((s) => s.selectFile)
  if (duplicates.length === 0) return null
  return (
    <div className="flex flex-col gap-2 p-3 border-b border-surface-border">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-1.5">
          <SectionHeader label="Duplicate Match" open={open} onToggle={onToggle} />
          <span className="text-[10px] text-gray-500">({duplicates.length + 1} files)</span>
        </div>
      </div>
      {open && (
        <>
          <p className="text-[10px] text-gray-400 leading-relaxed">
            {duplicates.length} other {duplicates.length === 1 ? 'file is' : 'files are'} linked to the same Music for Breathwork track listing.
            Only one file per track is used when building sessions — unlink the duplicates to resolve.
          </p>
          <DupeRow
            file={file}
            isCurrent
            onUnlink={() => unlinkMfb(file.id)}
          />
          {duplicates.map((d) => (
            <DupeRow
              key={d.id}
              file={d}
              onPrefer={() => {
                unlinkMfb(file.id)
                for (const other of duplicates) { if (other.id !== d.id) unlinkMfb(other.id) }
                selectFile(d.id)
              }}
              onUnlink={() => unlinkMfb(d.id)}
              onRemove={() => removeFile(d.id)}
            />
          ))}
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => { for (const d of duplicates) unlinkMfb(d.id) }}
              className="flex-1 py-1.5 text-[11px] rounded border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
            >
              Unlink the other{duplicates.length > 1 ? ` ${duplicates.length}` : ''}
            </button>
            <button
              type="button"
              onClick={() => { for (const d of duplicates) removeFile(d.id) }}
              className="flex-1 py-1.5 text-[11px] rounded border border-red-500/30 bg-red-500/5 text-red-400 hover:bg-red-500/15 transition-colors"
            >
              Remove the other{duplicates.length > 1 ? ` ${duplicates.length}` : ''}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/** One of the files, and what can be done with it. */
function DupeRow({ file, isCurrent, onPrefer, onUnlink, onRemove }: {
  file: LibraryFile
  isCurrent?: boolean
  onPrefer?: () => void
  onUnlink?: () => void
  onRemove?: () => void
}): JSX.Element {
  const { id, fileName, folderPath, format, sampleRate, fileSize } = file
  const previewFileId = useLibraryStore((s) => s.previewFileId)
  const setPreview = useLibraryStore((s) => s.setPreview)
  const isPlaying = previewFileId === id
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null)

  return (
    <div className={`flex flex-col gap-1 px-2 py-1.5 rounded border ${isCurrent ? 'border-accent/30 bg-accent/8' : 'border-surface-border bg-surface-hover'}`}>
      <div
        className="flex items-center gap-1.5 min-w-0"
        onMouseEnter={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          setTooltipPos({ x: rect.left, y: rect.top })
        }}
        onMouseLeave={() => setTooltipPos(null)}
      >
        <PreviewButton playing={isPlaying} onClick={() => (isPlaying ? setPreview(null, []) : setPreview(id, [id]))} />
        {isCurrent && <span className="text-[9px] text-accent uppercase tracking-wider shrink-0">current</span>}
        <span className="text-[11px] text-gray-200 truncate flex-1 min-w-0">{fileName}</span>
        {tooltipPos && (
          <div
            className="fixed z-[999] bg-black rounded p-2 text-[10px] text-gray-200 shadow-lg pointer-events-none border border-white/10 max-w-xs"
            style={{ left: tooltipPos.x, top: tooltipPos.y - 8, transform: 'translateY(-100%)' }}
          >
            <div className="font-medium break-all">{fileName}</div>
            <div className="text-gray-400 mt-0.5 break-all">{folderPath}</div>
            <div className="text-gray-500 mt-0.5 uppercase">{format} · {(sampleRate / 1000).toFixed(0)} kHz · {formatFileSize(fileSize)}</div>
          </div>
        )}
      </div>
      <span className="text-[10px] text-gray-500 truncate" title={folderPath}>{folderPath}</span>
      <div className="flex gap-2 items-center">
        <span className="text-[10px] text-gray-500 uppercase">{format}</span>
        <span className="text-[10px] text-gray-500">{(sampleRate / 1000).toFixed(0)} kHz</span>
        <span className="text-[10px] text-gray-500">{formatFileSize(fileSize)}</span>
        {(onPrefer || onUnlink || onRemove) && (
          <div className="flex gap-2 ml-auto shrink-0">
            {!isCurrent && onPrefer && (
              <button type="button" onClick={onPrefer}
                className="text-[10px] text-accent hover:text-white transition-colors font-medium">
                Use this file
              </button>
            )}
            {onUnlink && (
              <button type="button" onClick={onUnlink}
                className="text-[10px] text-gray-500 hover:text-gray-200 transition-colors">
                Unlink
              </button>
            )}
            {!isCurrent && onRemove && (
              <button type="button" onClick={onRemove}
                className="text-[10px] text-gray-500 hover:text-red-400 transition-colors">
                Remove
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
