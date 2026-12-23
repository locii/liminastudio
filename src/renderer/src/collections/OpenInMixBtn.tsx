/** "Open in Mix", or its progress and a way to cancel. */
export function OpenInMixBtn({
  opening, disabled, onOpen, onCancel,
}: {
  opening: boolean
  disabled?: boolean
  onOpen: () => void
  onCancel: () => void
}): JSX.Element {
  if (opening) return (
    <span className="flex items-center gap-1.5">
      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] text-accent/60 border border-accent/20 bg-accent/5 rounded">
        <svg className="w-2.5 h-2.5 animate-spin shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 1v2M6 9v2M1 6h2M9 6h2" /></svg>
        Opening…
      </span>
      <button type="button" onClick={onCancel}
        className="px-2 py-1 text-[10px] text-gray-400 border border-surface-border rounded hover:text-gray-200 hover:bg-surface-hover transition-colors">
        Cancel
      </button>
    </span>
  )
  return (
    <button type="button" onClick={onOpen} disabled={disabled}
      className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] text-accent border border-accent/40 bg-accent/10 rounded hover:bg-accent/20 transition-colors disabled:opacity-40">
      <svg className="w-2.5 h-2.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1 3h10M1 6h10M1 9h6" /></svg>
      Open in Mix
    </button>
  )
}
