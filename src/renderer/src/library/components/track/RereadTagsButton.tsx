import { useState } from 'react'

/** Re-read artist/album from the file's embedded tags on disk, overwriting any
 *  stale (e.g. leftover match) values. Manages its own transient busy/done state
 *  since the Library surface has no toast host. */
export function RereadTagsButton({ onReread }: { onReread: () => Promise<void> }): JSX.Element {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  return (
    <button
      type="button"
      disabled={state === 'busy'}
      onClick={async () => {
        setState('busy')
        try {
          await onReread()
          setState('done')
          setTimeout(() => setState('idle'), 1500)
        } catch {
          setState('idle')
        }
      }}
      className="self-start mt-1 text-[10px] text-gray-500 hover:text-gray-300 disabled:opacity-50 transition-colors"
      title="Overwrite artist & album from the file's embedded tags on disk"
    >
      {state === 'busy' ? 'Re-reading…' : state === 'done' ? 'Re-read ✓' : 'Re-read tags from file'}
    </button>
  )
}
