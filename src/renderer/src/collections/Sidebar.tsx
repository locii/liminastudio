import { useState } from 'react'

// Persists section open/closed state across remounts (survives workspace navigation).
const sectionState: Record<string, boolean> = {}

/** Collapsible section of the Playlists and Sessions sidebar. */
export function Section({
  label, count, children, defaultOpen = false,
}: {
  label: string
  count: number
  children: React.ReactNode
  defaultOpen?: boolean
}): JSX.Element {
  // On first ever render for this label use defaultOpen; on remounts use saved state.
  const [open, setOpen] = useState(() =>
    label in sectionState ? sectionState[label] : defaultOpen
  )

  const toggle = (): void => {
    setOpen((v) => {
      sectionState[label] = !v
      return !v
    })
  }

  return (
    <div className="border-b border-surface-border/60">
      <button
        type="button"
        onClick={toggle}
        className="flex items-center justify-between w-full px-3 py-2 text-[9px] uppercase tracking-wider text-gray-500 hover:text-gray-300 transition-colors select-none"
      >
        <span>{label}</span>
        <span className="flex items-center gap-1.5">
          {count > 0 && <span className="tracking-normal text-gray-600 normal-case">{count}</span>}
          <svg className={`w-2.5 h-2.5 transition-transform ${open ? '' : '-rotate-90'}`} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M2 3.5l3 3 3-3" />
          </svg>
        </span>
      </button>
      {open && children}
    </div>
  )
}

/** One playlist, template, session or mix. */
export function SidebarItem({
  label, sub, active, onClick,
}: {
  label: string
  sub?: string
  active: boolean
  onClick: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col w-full px-3 py-2 text-left transition-colors border-b border-surface-border/30 ${active ? 'bg-accent/15 text-accent' : 'text-gray-300 hover:bg-surface-hover'}`}
    >
      <span className="text-[11px] truncate leading-tight">{label}</span>
      {sub && <span className={`text-[10px] truncate leading-tight mt-0.5 ${active ? 'text-accent/70' : 'text-gray-500'}`}>{sub}</span>}
    </button>
  )
}

/** Open or close a section the next time it is shown, e.g. for a deep link. */
export function setSectionOpen(label: string, open: boolean): void {
  sectionState[label] = open
}
