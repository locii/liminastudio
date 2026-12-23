/** Columns of the Library's file list, left to right. */
export const FILE_COLUMNS = [
  { id: 'name', label: 'Name', sortKey: 'fileName', width: 300, min: 120 },
  { id: 'artist', label: 'Artist', sortKey: 'artist', width: 200, min: 60 },
  { id: 'album', label: 'Album', sortKey: 'album', width: 200, min: 60 },
  { id: 'hour', label: 'Hour', sortKey: 'hour', width: 350, min: 60 }, // fits its content until dragged
  { id: 'intensity', label: 'Intensity', sortKey: 'intensity', width: 70, min: 32 },
  { id: 'affective', label: 'Affective', sortKey: 'affective', width: 70, min: 32 },
  { id: 'activation', label: 'Activation', sortKey: 'activation', width: 78, min: 32 },
  { id: 'spaciousness', label: 'Spaciousness', sortKey: 'spaciousness', width: 92, min: 32 },
  { id: 'tension', label: 'Tension', sortKey: 'tension', width: 60, min: 32 },
  { id: 'energy', label: 'Energy', sortKey: 'energy', width: 56, min: 32 },
  { id: 'valence', label: 'Valence', sortKey: 'valence', width: 60, min: 32 },
  { id: 'danceability', label: 'Danceability', sortKey: 'danceability', width: 92, min: 32 },
  { id: 'duration', label: 'Duration', sortKey: 'duration', width: 68, min: 42 },
  { id: 'format', label: 'Format', sortKey: 'format', width: 60, min: 32 },
  { id: 'size', label: 'Size', sortKey: 'fileSize', width: 64, min: 46 },
  { id: 'added', label: 'Added', sortKey: 'dateAdded', width: 72, min: 52 },
] as const

type FileColumn = (typeof FILE_COLUMNS)[number]
export type ColumnId = FileColumn['id']
export type SortKey = FileColumn['sortKey']
export type ColumnWidths = Record<ColumnId, number>
/** Saved widths. The hour column fits its content until the user drags it. */
export type StoredWidths = ColumnWidths & { hourUserSet: boolean }

const STORAGE_KEY = 'library-file-list-column-widths-v7'
/** Gap between columns, where the resize handle sits. */
export const GRIP_PX = 8
const ROW_PADDING_PX = 24 // px-3 each side

function widthsFrom(get: (c: FileColumn) => number): ColumnWidths {
  return Object.fromEntries(FILE_COLUMNS.map((c) => [c.id, get(c)])) as ColumnWidths
}

export function readStoredWidths(): StoredWidths {
  let saved: Record<string, unknown> = {}
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    if (parsed && typeof parsed === 'object') saved = parsed as Record<string, unknown>
  } catch { /* unreadable: use the defaults */ }
  return {
    ...widthsFrom((c) => {
      const v = saved[c.id]
      return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : c.width
    }),
    hourUserSet: saved.hourUserSet === true,
  }
}

export function storeWidths(widths: StoredWidths): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(widths)) } catch { /* storage full */ }
}

/** Drag the handle after column `grip` by `dx`: that column and the next share the change. */
export function resizeColumns(grip: number, base: ColumnWidths, dx: number): ColumnWidths {
  const left = FILE_COLUMNS[grip]
  const right = FILE_COLUMNS[grip + 1]
  if (!left || !right) return base
  const sum = base[left.id] + base[right.id]
  const width = Math.max(left.min, Math.min(sum - right.min, base[left.id] + dx))
  return { ...base, [left.id]: width, [right.id]: sum - width }
}

export function gripTouchesHour(grip: number): boolean {
  return FILE_COLUMNS[grip]?.id === 'hour' || FILE_COLUMNS[grip + 1]?.id === 'hour'
}

export function tableWidth(widths: ColumnWidths): number {
  return ROW_PADDING_PX + (FILE_COLUMNS.length - 1) * GRIP_PX + FILE_COLUMNS.reduce((sum, c) => sum + widths[c.id], 0)
}

/** Width that shows every hour tag in a cell: about 5.5px a letter, plus padding and gaps. */
export function hourCellWidth(tags: readonly string[]): number {
  if (tags.length === 0) return 0
  return Math.ceil(8 + (tags.length - 1) * 4 + tags.reduce((sum, t) => sum + t.length * 5.5 + 12, 0))
}
