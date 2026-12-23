import type { LibraryFile } from '../../types'
import { formatTenths } from '../../../ui/format'

const CUES = [
  { key: 'clipStartMs', label: 'S', text: 'text-blue-400', dot: 'bg-blue-400' },
  { key: 'clipEndMs', label: 'E', text: 'text-violet-400', dot: 'bg-violet-400' },
  { key: 'introEndMs', label: 'In', text: 'text-teal-400', dot: 'bg-teal-500' },
  { key: 'outroStartMs', label: 'Out', text: 'text-orange-400', dot: 'bg-orange-500' },
] as const

export function hasCuePoints(file: LibraryFile): boolean {
  return CUES.some((c) => file[c.key] != null)
}

/** The cue points set on a track, in one line. */
export function CueSummary({ file, onEdit }: { file: LibraryFile; onEdit: () => void }): JSX.Element | null {
  if (!hasCuePoints(file)) return null
  return (
    <div className="flex items-center gap-3 flex-wrap px-3 py-1.5 border-b border-surface-border shrink-0">
      {CUES.map((c) => {
        const ms = file[c.key]
        return ms == null ? null : (
          <span key={c.key} className={`flex items-center gap-1 text-[10px] font-mono ${c.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${c.dot}`} />
            {c.label} {formatTenths(ms / 1000)}
          </span>
        )
      })}
      <button type="button" onClick={onEdit} className="ml-auto text-[10px] text-gray-500 hover:text-gray-300 transition-colors">
        Edit
      </button>
    </div>
  )
}
