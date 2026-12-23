import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LibraryFile, MfbPlaylistTrack } from '../types'
import { useLibraryStore } from '../store/libraryStore'
import { analyzingFeatureIds, subscribeAnalyzing } from '../lib/featureScan'
import { isInFolder } from '../lib/isInFolder'
import { FILE_COLUMNS, gripTouchesHour, hourCellWidth, readStoredWidths, resizeColumns, storeWidths, tableWidth } from '../lib/fileColumns'
import type { ColumnWidths, SortKey, StoredWidths } from '../lib/fileColumns'
import { findDuplicateIds, matchesQuery } from '../lib/fileFilters'
import { hourTagsForFile, nextSort, sortFiles } from '../lib/fileSort'
import type { SortEntry } from '../lib/fileSort'
import { isEditableFocused } from '../../isEditableFocused'
import { isDialogOpen } from '../../useDialog'
import { FileContextMenu } from './files/FileContextMenu'
import { FileListHeader } from './files/FileListHeader'
import { FileRow, ROW_HEIGHT } from './files/FileRow'
import { MissingPlaylistRows } from './files/MissingPlaylistRows'
import { RemovedFiles } from './files/RemovedFiles'
import { RowTooltip } from './files/RowTooltip'
import { SearchBar } from './files/SearchBar'
import type { FilterChip } from './files/SearchBar'

/** Rows drawn beyond each edge of the view. */
const OVERSCAN = 5

/** The Library's file list: filters, sorting and columns, drawing only the rows in view. */
export function FileList(): JSX.Element {
  const removedFiles = useLibraryStore((s) => s.removedFiles)
  const pendingMatches = useLibraryStore((s) => s.pendingMatches)
  const watchedFolders = useLibraryStore((s) => s.watchedFolders)
  const selectedFolderId = useLibraryStore((s) => s.selectedFolderId)
  const selectedTags = useLibraryStore((s) => s.selectedTags)
  const selectedFileId = useLibraryStore((s) => s.selectedFileId)
  const selectFile = useLibraryStore((s) => s.selectFile)
  const scanning = useLibraryStore((s) => s.scanning)
  const playlists = useLibraryStore((s) => s.playlists)
  const selectedPlaylistId = useLibraryStore((s) => s.selectedPlaylistId)
  const selectedPlaylistDetail = useLibraryStore((s) => s.selectedPlaylistDetail)
  const previewFileId = useLibraryStore((s) => s.previewFileId)
  const setPreview = useLibraryStore((s) => s.setPreview)
  const unmatchedOnly = useLibraryStore((s) => s.unmatchedOnly)
  const setUnmatchedOnly = useLibraryStore((s) => s.setUnmatchedOnly)
  const allFiles = useLibraryStore((s) => s.files)
  // Search text lives in the store so it persists across a workspace switch.
  const query = useLibraryStore((s) => s.searchQuery)
  const setQuery = useLibraryStore((s) => s.setSearchQuery)

  const [pendingOnly, setPendingOnly] = useState(false)
  const [duplicateOnly, setDuplicateOnly] = useState(false)
  const [showRemoved, setShowRemoved] = useState(false)
  const [sorts, setSorts] = useState<SortEntry[]>([{ key: 'fileName', dir: 'asc' }])
  const onSort = useCallback((key: SortKey, add: boolean) => setSorts((prev) => nextSort(prev, key, add)), [])

  // ── Which files to show ──────────────────────────────────────────────────
  // Memoised because the list re-renders on every scroll event, and filtering
  // and sorting a 20k-track library each time would make scrolling stutter.

  const q = query.trim().toLowerCase()
  const duplicateIds = useMemo(() => findDuplicateIds(allFiles), [allFiles])
  const unmatchedCount = useMemo(() => allFiles.filter((f) => f.mfbTrackId == null).length, [allFiles])
  const missingPlaylistTracks: MfbPlaylistTrack[] = useMemo(() => {
    if (selectedPlaylistId === null || !selectedPlaylistDetail) return []
    const libraryIds = new Set(allFiles.map((f) => f.mfbTrackId).filter((id): id is number => id !== null))
    return selectedPlaylistDetail.segments.flatMap((s) => s.tracks).filter((t) => !libraryIds.has(t.id))
  }, [selectedPlaylistId, selectedPlaylistDetail, allFiles])

  const files = useMemo(() => {
    // Apply folder, tag, or playlist filter
    let result = allFiles
    if (selectedPlaylistId !== null) {
      const playlist = playlists.find((p) => p.id === selectedPlaylistId)
      result = playlist
        ? result.filter((f) => f.mfbTrackId !== null && playlist.trackIds.includes(f.mfbTrackId))
        : []
    } else if (selectedFolderId !== null) {
      const folder = watchedFolders.find((w) => w.id === selectedFolderId)
      result = folder ? result.filter((f) => isInFolder(f.filePath, folder.path)) : []
    } else if (selectedTags.length > 0) {
      result = result.filter((f) => selectedTags.every((t) => f.tags.includes(t)))
    }

    // Apply pending filter
    if (pendingOnly) result = result.filter((f) => !!pendingMatches[f.id])

    // Apply duplicate filter
    if (duplicateOnly) result = result.filter((f) => duplicateIds.has(f.id))

    // Apply unmatched filter
    if (unmatchedOnly) result = result.filter((f) => f.mfbTrackId == null)

    if (q) result = result.filter((f) => matchesQuery(f, q))

    return sortFiles(result, sorts)
  }, [allFiles, selectedPlaylistId, playlists, selectedFolderId, watchedFolders, selectedTags, pendingOnly, pendingMatches, duplicateOnly, duplicateIds, unmatchedOnly, q, sorts])
  const filesRef = useRef(files)
  filesRef.current = files
  const scanningFirst = scanning && files.length === 0

  // ── Columns ──────────────────────────────────────────────────────────────

  const [storedWidths, setStoredWidths] = useState<StoredWidths>(readStoredWidths)
  useEffect(() => { storeWidths(storedWidths) }, [storedWidths])

  // Until the user drags the hour column, it fits the widest set of tags.
  const hourAutoFit = useMemo(() => {
    let w: number = FILE_COLUMNS.find((c) => c.id === 'hour')?.min ?? 0
    if (!storedWidths.hourUserSet) for (const f of files) w = Math.max(w, hourCellWidth(hourTagsForFile(f.tags)))
    return w
  }, [files, storedWidths.hourUserSet])
  const widths: ColumnWidths = useMemo(
    () => (storedWidths.hourUserSet ? storedWidths : { ...storedWidths, hour: hourAutoFit }),
    [storedWidths, hourAutoFit],
  )

  const colDragRef = useRef<{ grip: number; startX: number; snapshot: ColumnWidths } | null>(null)
  const onGripMouseDown = (grip: number, e: React.MouseEvent): void => {
    e.preventDefault()
    e.stopPropagation()
    colDragRef.current = { grip, startX: e.clientX, snapshot: widths }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }
  useEffect(() => {
    function move(e: globalThis.MouseEvent): void {
      const drag = colDragRef.current
      if (!drag) return
      const dx = e.clientX - drag.startX
      const next = resizeColumns(drag.grip, drag.snapshot, dx)
      setStoredWidths((prev) => ({
        ...prev,
        ...next,
        hourUserSet: prev.hourUserSet || gripTouchesHour(drag.grip),
      }))
    }
    function up(): void {
      if (!colDragRef.current) return
      colDragRef.current = null
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  }, [])

  // ── Rows in view ─────────────────────────────────────────────────────────

  const scrollRef = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [containerHeight, setContainerHeight] = useState(400)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    setContainerHeight(el.clientHeight)
    const ro = new ResizeObserver(() => setContainerHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [showRemoved, scanningFirst]) // the list isn't on screen in either of those

  useEffect(() => {
    if (!selectedFileId) return
    const idx = filesRef.current.findIndex((f) => f.id === selectedFileId)
    if (idx < 0) return
    const el = scrollRef.current
    if (!el) return
    const rowTop = idx * ROW_HEIGHT
    const rowBottom = rowTop + ROW_HEIGHT
    if (rowTop < el.scrollTop || rowBottom > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, rowTop - el.clientHeight / 2 + ROW_HEIGHT / 2)
    }
  }, [selectedFileId])

  const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN)
  const last = Math.min(files.length, Math.ceil((scrollTop + containerHeight) / ROW_HEIGHT) + OVERSCAN)

  // Show per-row progress when feature estimates start and finish.
  const [, onAnalyzingChange] = useState(0)
  useEffect(() => subscribeAnalyzing(() => onAnalyzingChange((n) => n + 1)), [])

  // ── Row actions (stable, so rows can be memoised) ────────────────────────

  const [multiSelectedIds, setMultiSelectedIds] = useState<Set<string>>(new Set())
  const lastClickedIdRef = useRef<string | null>(null)
  const onRowClick = useCallback((file: LibraryFile, e: React.MouseEvent) => {
    const lastClicked = lastClickedIdRef.current
    if (e.shiftKey && !e.metaKey && !e.ctrlKey && lastClicked) {
      const ids = filesRef.current.map((f) => f.id)
      const a = ids.indexOf(lastClicked)
      const b = ids.indexOf(file.id)
      if (a >= 0) setMultiSelectedIds(new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1)))
      return
    }
    lastClickedIdRef.current = file.id
    if (e.metaKey || e.ctrlKey) {
      setMultiSelectedIds((prev) => {
        const next = new Set(prev)
        if (!next.delete(file.id)) next.add(file.id)
        return next
      })
    } else {
      setMultiSelectedIds(new Set())
      selectFile(file.id === useLibraryStore.getState().selectedFileId ? null : file.id)
    }
  }, [selectFile])

  const onPreview = useCallback((file: LibraryFile, toggle: boolean) => {
    if (toggle && useLibraryStore.getState().previewFileId === file.id) setPreview(null, [])
    else setPreview(file.id, filesRef.current.map((f) => f.id))
  }, [setPreview])

  const [contextMenu, setContextMenu] = useState<{ file: LibraryFile; x: number; y: number } | null>(null)
  const onContextMenu = useCallback((file: LibraryFile, e: React.MouseEvent) => {
    setContextMenu({ file, x: e.clientX, y: e.clientY })
  }, [])
  const closeContextMenu = useCallback(() => setContextMenu(null), [])

  // Details appear once the pointer has been over a row for a second.
  const [tooltip, setTooltip] = useState<{ file: LibraryFile; x: number; y: number } | null>(null)
  const hoverRef = useRef<{ id: string; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  const onHover = useCallback((file: LibraryFile | null, e: React.MouseEvent) => {
    const hover = hoverRef.current
    if (file && hover?.id === file.id) { hover.x = e.clientX; hover.y = e.clientY; return }
    if (hover) clearTimeout(hover.timer)
    setTooltip(null)
    hoverRef.current = file && {
      id: file.id, x: e.clientX, y: e.clientY,
      timer: setTimeout(() => { if (hoverRef.current) setTooltip({ file, x: hoverRef.current.x, y: hoverRef.current.y }) }, 1000),
    }
  }, [])
  useEffect(() => () => { if (hoverRef.current) clearTimeout(hoverRef.current.timer) }, [])

  // Confirms "Add to Mix" and "Add to Session": the Library has no toasts.
  const [addedFlash, setAddedFlash] = useState<string | null>(null)
  useEffect(() => {
    if (!addedFlash) return
    const t = setTimeout(() => setAddedFlash(null), 2200)
    return () => clearTimeout(t)
  }, [addedFlash])

  // Cmd+C copies the selected file to clipboard
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key === 'c' && selectedFileId && !isEditableFocused() && !isDialogOpen()) {
        const f = allFiles.find((x) => x.id === selectedFileId)
        if (f) window.electronAPI.copyFile(f.filePath)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedFileId, allFiles])

  const filters: FilterChip[] = [
    { label: 'pending', count: Object.keys(pendingMatches).length, active: pendingOnly, onToggle: () => setPendingOnly((v) => !v), activeClass: 'bg-accent/30 text-accent border-accent/40' },
    { label: 'dupes', count: duplicateIds.size, active: duplicateOnly, onToggle: () => setDuplicateOnly((v) => !v), activeClass: 'bg-yellow-500/25 text-yellow-300 border-yellow-500/40' },
    { label: 'unlinked', count: unmatchedCount, active: unmatchedOnly, onToggle: () => setUnmatchedOnly(!unmatchedOnly), activeClass: 'bg-gray-500/25 text-gray-300 border-gray-500/40' },
    { label: 'removed', count: removedFiles.length, active: showRemoved, onToggle: () => setShowRemoved((v) => !v), activeClass: 'bg-red-500/20 text-red-400 border-red-500/40' },
  ]
  const searchBar = <SearchBar query={query} onChange={setQuery} filters={filters} />

  if (showRemoved) {
    return <div className="flex flex-col flex-1 min-w-0 overflow-hidden">{searchBar}<RemovedFiles q={q} /></div>
  }
  if (scanningFirst) {
    return (
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {searchBar}
        <div className="flex items-center justify-center flex-1 text-xs text-gray-500">Scanning…</div>
      </div>
    )
  }

  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
      {searchBar}

      {/* Scrolls both ways; the header sticks to the top and moves sideways with the rows. */}
      <div ref={scrollRef} className="flex-1 overflow-auto" onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
        <div style={{ minWidth: tableWidth(widths) }}>
          <FileListHeader widths={widths} sorts={sorts} onSort={onSort} onGripMouseDown={onGripMouseDown} />

          {files.length === 0 ? (
            <div className="flex items-center justify-center h-16 text-xs text-gray-500">{q ? 'No results' : 'No files'}</div>
          ) : (
            <div style={{ paddingTop: first * ROW_HEIGHT, paddingBottom: Math.max(0, files.length - last) * ROW_HEIGHT }}>
              {files.slice(first, last).map((file) => (
                <FileRow
                  key={file.id}
                  file={file}
                  widths={widths}
                  selected={selectedFileId === file.id}
                  multiSelected={multiSelectedIds.has(file.id)}
                  previewing={previewFileId === file.id}
                  pending={pendingMatches[file.id]}
                  duplicate={duplicateIds.has(file.id)}
                  analyzing={analyzingFeatureIds.has(file.id)}
                  onClick={onRowClick}
                  onPreview={onPreview}
                  onContextMenu={onContextMenu}
                  onHover={onHover}
                />
              ))}
            </div>
          )}

          {missingPlaylistTracks.length > 0 && <MissingPlaylistRows tracks={missingPlaylistTracks} widths={widths} />}
        </div>
      </div>

      {addedFlash && (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 px-3.5 py-2 rounded-lg border border-surface-border bg-surface-panel shadow-xl text-[12px] text-gray-200 flex items-center gap-2">
          <svg className="w-3.5 h-3.5 text-green-400" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2.5 7.5l3 3 6-7" />
          </svg>
          {addedFlash}
        </div>
      )}

      {contextMenu && (
        <FileContextMenu
          file={contextMenu.file}
          ids={multiSelectedIds.has(contextMenu.file.id) ? [...multiSelectedIds] : [contextMenu.file.id]}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={closeContextMenu}
          onAdded={setAddedFlash}
          onRemoved={() => setMultiSelectedIds(new Set())}
        />
      )}

      {tooltip && <RowTooltip {...tooltip} />}

      {/* Footer count */}
      <div className="h-6 shrink-0 flex items-center justify-between px-3 border-t border-surface-border text-[10px] text-gray-500 select-none">
        <span>
          {files.length} file{files.length === 1 ? '' : 's'}
          {q && allFiles.length > files.length && (
            <span className="ml-1">of {allFiles.length}</span>
          )}
          {scanning && <span className="ml-2 text-accent">Scanning…</span>}
        </span>
        {allFiles.length > 0 && (
          <span className="text-gray-500">
            <span className={allFiles.length - unmatchedCount === allFiles.length ? 'text-accent' : 'text-gray-400'}>{allFiles.length - unmatchedCount}</span>
            {' / '}{allFiles.length} matched
          </span>
        )}
      </div>
    </div>
  )
}
