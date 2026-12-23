import type { LibraryFile } from '../../types'
import { hourTagsForFile } from '../../lib/fileSort'

/** Details shown after hovering a row for a second. */
export function RowTooltip({ file: f, x, y }: { file: LibraryFile; x: number; y: number }): JSX.Element {
  const hourTags = hourTagsForFile(f.tags)
  const af = f.audioFeatures
  const afFields: [string, number | null | undefined][] = af ? [
    ['Intensity', af.intensity],
    ['Affective', af.affective_intensity],
    ['Activation', af.activation_intensity],
    ['Energy', af.energy],
    ['Valence', af.valence],
    ['Danceability', af.danceability],
    ['Spaciousness', af.spaciousness],
    ['Tension', af.tension],
    ['Tempo', af.tempo],
  ] : []
  return (
    <div
      className="fixed z-[999] bg-black rounded p-2 text-[10px] leading-snug border border-white/10 max-w-xs pointer-events-none"
      style={{ left: x + 12, top: y - 8, transform: 'translateY(-100%)' }}
    >
      {f.trackTitle && <div className="font-medium text-gray-100 break-all">{f.trackTitle}</div>}
      {(f.artist || f.album) && (
        <div className="text-gray-400 mt-0.5">{[f.artist, f.album].filter(Boolean).join(' — ')}</div>
      )}
      {hourTags.length > 0 && (
        <div className="text-gray-500 mt-0.5">{hourTags.join(', ')}</div>
      )}
      <div className="text-gray-500 mt-0.5 break-all">{f.folderPath}</div>
      {afFields.length > 0 && (
        <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5">
          {afFields.map(([label, val]) => (
            val != null && Number.isFinite(val) ? (
              <div key={label} className="flex items-center gap-1">
                <span className="w-16 text-gray-500 shrink-0">{label}</span>
                <div className="flex-1 h-1 overflow-hidden rounded bg-white/10">
                  <div className="h-full rounded bg-accent/60" style={{ width: `${Math.min(100, Math.max(0, (val as number) * 100))}%` }} />
                </div>
                <span className="text-gray-500 tabular-nums">{(val as number).toFixed(2)}</span>
              </div>
            ) : null
          ))}
        </div>
      )}
    </div>
  )
}
