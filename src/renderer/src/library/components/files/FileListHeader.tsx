import { Fragment } from 'react'
import type { CSSProperties } from 'react'
import { FILE_COLUMNS } from '../../lib/fileColumns'
import type { ColumnWidths, SortKey } from '../../lib/fileColumns'
import type { SortDir, SortEntry } from '../../lib/fileSort'
import { GripSpacer } from './GripSpacer'

interface Props {
  widths: ColumnWidths
  sorts: SortEntry[]
  onSort: (key: SortKey, add: boolean) => void
  onGripMouseDown: (grip: number, e: React.MouseEvent) => void
}

/** Column headings: click to sort, drag the gaps to resize. */
export function FileListHeader({ widths, sorts, onSort, onGripMouseDown }: Props): JSX.Element {
  return (
    <div data-tour="column-headers" className="sticky top-0 z-10 flex items-stretch px-3 h-7 border-b border-surface-border bg-surface-panel text-[10px] uppercase tracking-wider select-none">
      {FILE_COLUMNS.map((c, i) => {
        const at = sorts.findIndex((e) => e.key === c.sortKey)
        return (
          <Fragment key={c.id}>
            <SortHeader
              label={c.label}
              dir={at >= 0 ? sorts[at].dir : null}
              sortIndex={at >= 0 && sorts.length > 1 ? at + 1 : null}
              style={{ width: widths[c.id] }}
              onSort={(add) => onSort(c.sortKey, add)}
            />
            {i < FILE_COLUMNS.length - 1 && <GripSpacer onGripMouseDown={(e) => onGripMouseDown(i, e)} />}
          </Fragment>
        )
      })}
    </div>
  )
}

function SortHeader({ label, dir, sortIndex, style, onSort }: {
  label: string
  /** Null when the list isn't sorted by this column. */
  dir: SortDir | null
  /** Place in a multi-column sort. */
  sortIndex: number | null
  style: CSSProperties
  onSort: (add: boolean) => void
}): JSX.Element {
  return (
    <button
      type="button"
      role="columnheader"
      title="Shift+click to add secondary sort"
      aria-sort={dir === null ? 'none' : dir === 'asc' ? 'ascending' : 'descending'}
      style={style}
      onClick={(e) => onSort(e.shiftKey)}
      className={`group flex items-center gap-0.5 min-w-0 text-gray-300 hover:text-gray-300 transition-colors shrink-0 text-left py-1.5`}
    >
      <span className="truncate">{label}</span>
      {sortIndex !== null && (
        <span className="shrink-0 text-[8px] text-accent/60 tabular-nums leading-none">{sortIndex}</span>
      )}
      <span
        className={`shrink-0 tabular-nums text-[9px] leading-none ${
          dir ? 'text-accent' : 'text-transparent group-hover:text-gray-600'
        }`}
        aria-hidden
      >
        {dir === 'desc' ? '↓' : '↑'}
      </span>
    </button>
  )
}
