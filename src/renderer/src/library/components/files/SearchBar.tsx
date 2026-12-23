import { CloseButton } from '../../../ui/CloseButton'

export interface FilterChip {
  label: string
  count: number
  active: boolean
  onToggle: () => void
  /** Colours while the filter is on. */
  activeClass: string
}

/** Search box, with a chip for each filter that would show something. */
export function SearchBar({ query, onChange, filters }: {
  query: string
  onChange: (v: string) => void
  filters: FilterChip[]
}): JSX.Element {
  return (
    <div data-tour="search-bar" className="flex items-center h-8 gap-2 px-3 border-b border-surface-border bg-surface-panel shrink-0">
      <svg className="w-3 h-3 text-gray-500 shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="5" cy="5" r="3.5" />
        <path d="M8 8l2.5 2.5" />
      </svg>
      <input
        type="text"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search files, artists, albums, tags…"
        className="flex-1 bg-transparent text-[11px] text-gray-300 placeholder-gray-500 outline-none"
      />
      {query && <CloseButton onClick={() => onChange('')} label="Clear search" size="w-3 h-3" />}
      {filters.filter((f) => f.count > 0).map((f) => (
        <button
          key={f.label}
          type="button"
          aria-pressed={f.active}
          onClick={f.onToggle}
          className={`shrink-0 flex items-center gap-1 px-1.5 py-px text-[9px] font-medium rounded border transition-colors ${
            f.active ? f.activeClass : 'bg-surface-hover text-gray-500 border-surface-border hover:text-gray-300'
          }`}
        >
          {f.label}
          <span className="tabular-nums">{f.count}</span>
        </button>
      ))}
    </div>
  )
}
