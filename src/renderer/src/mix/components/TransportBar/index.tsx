import { useEffect, useRef, useState, useCallback } from 'react'
import { useSessionStore } from '../../store/sessionStore'
import { useTransportStore } from '../../store/transportStore'
import { audioEngine } from '../../audio/audioEngine'
import { KeyboardShortcuts } from '../KeyboardShortcuts'
import { isDialogOpen } from '../../../useDialog'

interface Props {
  onAddTrack: () => void
  onAddEmptyTrack: () => void
  onExportMix: () => void
  onExportPDF: () => void
  onNewSession: () => void
  onOpen: () => void
  onImport: () => void
  onSave: () => void
  onSaveAs: () => void
  onRevertBackup: () => void
  onCollect: () => void
  onExportZip: () => void
  onRebuildWaveforms: () => void
  onExportWaveformData: () => void
  onReadyCheck: () => void
  onMatchLoudness: () => void
  onOpenRecent: (filePath: string) => void
  onFitToWindow: () => void
  onFocusPlayhead: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  libraryOpen: boolean
  onToggleLibrary: () => void
}

export function TransportBar({
  onAddTrack, onAddEmptyTrack, onExportMix, onExportPDF,
  onNewSession, onOpen, onImport, onSave, onSaveAs, onRevertBackup, onCollect, onExportZip,
  onRebuildWaveforms, onExportWaveformData, onReadyCheck, onMatchLoudness, onOpenRecent,
  onFitToWindow, onFocusPlayhead, onZoomIn, onZoomOut, libraryOpen, onToggleLibrary,
}: Props): JSX.Element {
  const playing = useTransportStore((s) => s.playing)
  const zoom = useTransportStore((s) => s.zoom)
  const setZoom = useTransportStore((s) => s.setZoom)
  const toggleLoop = useTransportStore((s) => s.toggleLoop)

  const tracks = useSessionStore((s) => s.tracks)
  const clips = useSessionStore((s) => s.clips)
  const isDirty = useSessionStore((s) => s.isDirty)
  const currentFilePath = useSessionStore((s) => s.currentFilePath)
  const sessionLabel = useSessionStore((s) => s.sessionLabel)
  const setSessionLabel = useSessionStore((s) => s.setSessionLabel)

  const [fileMenuOpen, setFileMenuOpen] = useState(false)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [recentOpen, setRecentOpen] = useState(false)
  const [recentSessions, setRecentSessions] = useState<string[]>([])
  const fileMenuRef = useRef<HTMLDivElement>(null)
  const addMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!fileMenuOpen) { setRecentOpen(false); return }
    window.electronAPI.getRecentSessions().then(setRecentSessions).catch(() => {})
  }, [fileMenuOpen])

  // Close dropdowns when clicking outside
  useEffect(() => {
    if (!fileMenuOpen) return
    const handler = (e: MouseEvent): void => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target as Node)) setFileMenuOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [fileMenuOpen])

  useEffect(() => {
    if (!addMenuOpen) return
    const handler = (e: MouseEvent): void => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) setAddMenuOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [addMenuOpen])

  const menuAction = (fn: () => void) => () => { setFileMenuOpen(false); fn() }
  const addMenuAction = (fn: () => void) => () => { setAddMenuOpen(false); fn() }

  const handlePlayStop = async (): Promise<void> => {
    if (playing) { audioEngine.pause() } else { await audioEngine.play(clips, tracks) }
  }
  const handleStop = (): void => { audioEngine.seek(0) }

  useEffect(() => {
    const handler = async (e: KeyboardEvent): Promise<void> => {
      const activeEl = document.activeElement as HTMLElement | null
      const tag = activeEl?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || activeEl?.isContentEditable) return
      const mod = e.metaKey || e.ctrlKey
      if (mod) return
      if (e.key === '?' && (shortcutsOpen || !isDialogOpen())) { e.preventDefault(); setShortcutsOpen((v) => !v); return }
      if (isDialogOpen()) return
      if (e.code === 'Space') { e.preventDefault(); await handlePlayStop() }
      if (e.code === 'KeyR') { e.preventDefault(); handleStop() }
      if (e.code === 'KeyL') { e.preventDefault(); toggleLoop() }
      if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(zoom * 1.5) }
      if (e.key === '-') { e.preventDefault(); setZoom(zoom / 1.5) }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [playing, clips, tracks, toggleLoop, zoom, setZoom, shortcutsOpen])

  const derivedName = sessionLabel ||
    (currentFilePath ? currentFilePath.split(/[\\/]/).pop()?.replace(/\.limina$/, '') : null) ||
    'Unsaved session'
  const sessionName = derivedName

  const [renamingSession, setRenamingSession] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const renameInputRef = useRef<HTMLInputElement>(null)

  const startRename = useCallback(() => {
    setRenameValue(derivedName === 'Unsaved session' ? '' : derivedName)
    setRenamingSession(true)
    setTimeout(() => renameInputRef.current?.select(), 0)
  }, [derivedName])

  const commitRename = useCallback(() => {
    const trimmed = renameValue.trim()
    if (trimmed) setSessionLabel(trimmed)
    setRenamingSession(false)
  }, [renameValue, setSessionLabel])

  return (
    <div className="flex items-center gap-3 px-3 border-b h-11 bg-surface-panel border-surface-border shrink-0">

      {/* File + Add/?/Tour — tight left cluster, always closed outside the conditional */}
      <div className="flex items-center gap-1 shrink-0">

        {/* File dropdown */}
        <div className="relative" ref={fileMenuRef} data-tour="file-menu">
          <button
            onClick={() => setFileMenuOpen((v) => !v)}
            className={`h-6 flex items-center gap-1 px-2 text-[11px] transition-colors ${
              fileMenuOpen ? 'text-gray-200' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            File
            <svg className="w-2 h-2 opacity-40" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 1l4 4 4-4" />
            </svg>
          </button>

          {fileMenuOpen && (
            <div className="absolute left-0 top-full z-[200] py-1 mt-1 w-56 text-[11px] rounded border shadow-xl bg-surface-panel border-surface-border">
              <MenuItem label="New Session" onClick={menuAction(onNewSession)} />
              <Divider />

              {/* Open flyout: "Open Session…" plus the recent list underneath */}
              <div
                className="relative"
                onMouseEnter={() => setRecentOpen(true)}
                onMouseLeave={() => setRecentOpen(false)}
              >
                <button className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] text-gray-300 hover:bg-surface-hover transition-colors text-left">
                  <span>Open</span>
                  <svg className="w-3 h-3 text-gray-500" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 2l4 3-4 3" />
                  </svg>
                </button>
                {recentOpen && (
                  <div className="absolute left-full top-0 z-[210] py-1 w-64 max-h-96 overflow-y-auto rounded border shadow-xl bg-surface-panel border-surface-border text-[11px]">
                    <MenuItem label="Open Session…" shortcut="⌘O" onClick={menuAction(onOpen)} />
                     <MenuItem label="Import session" onClick={menuAction(onImport)} />
                    <Divider />
                    <div className="px-3 py-1 text-[10px] uppercase tracking-wider text-gray-500">Recent</div>
                    {recentSessions.length > 0 ? recentSessions.map((filePath) => {
                      const name = filePath.split(/[\\/]/).pop()?.replace(/\.limina$/, '') ?? filePath
                      return (
                        <button
                          key={filePath}
                          title={filePath}
                          onClick={menuAction(() => onOpenRecent(filePath))}
                          className="w-full flex flex-col px-3 py-1.5 text-left hover:bg-surface-hover transition-colors"
                        >
                          <span className="text-gray-300 truncate">{name}</span>
                          <span className="text-gray-500 text-[10px] truncate">{filePath}</span>
                        </button>
                      )
                    }) : (
                      <div className="px-3 py-1.5 text-gray-500">No recent sessions</div>
                    )}
                  </div>
                )}
              </div>
              <Divider />
              <MenuItem
                label="Save"
                shortcut="⌘S"
                onClick={menuAction(onSave)}
                highlight={isDirty}
              />
              <MenuItem label="Save As New Project…" shortcut="⌘⇧S" onClick={menuAction(onSaveAs)} />
              <MenuItem label="Revert to Backup…" onClick={menuAction(onRevertBackup)} />
              <Divider />
              <MenuItem label="Pre-session Check…" onClick={menuAction(onReadyCheck)} />
              <MenuItem label="Export Mix…" shortcut="⌘E" onClick={menuAction(onExportMix)} />
              <Submenu label="Share">
                <MenuItem label="Collect Project Files" onClick={menuAction(onCollect)} />
                <MenuItem label="Export Project as ZIP…" onClick={menuAction(onExportZip)} />
                <MenuItem label="Export Track Listing PDF…" onClick={menuAction(onExportPDF)} />
              </Submenu>
              <Divider />
              <Submenu label="Utilities">
                <MenuItem label="Match Loudness of All Clips" onClick={menuAction(onMatchLoudness)} />
                <MenuItem label="Rebuild Waveforms" onClick={menuAction(onRebuildWaveforms)} />
                <MenuItem label="Export Waveform Data…" onClick={menuAction(onExportWaveformData)} />
              </Submenu>
            </div>
          )}
        </div>

        {/* Add / ? / Tour — only visible when tracks exist */}
        {tracks.length > 0 && (<>
          <div className="relative" ref={addMenuRef} data-tour="add-track">
            <button
              onClick={() => setAddMenuOpen((v) => !v)}
              className="h-6 flex items-center gap-1 px-2 text-[11px] text-gray-400 hover:text-gray-200 transition-colors"
              title="Add track"
            >
              Add
              <svg className="w-2.5 h-2.5 opacity-40" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 1l4 4 4-4" />
              </svg>
            </button>
            {addMenuOpen && (
              <div className="absolute left-0 top-full z-[200] py-1 mt-1 w-44 text-[11px] rounded border shadow-xl bg-surface-panel border-surface-border">
                <MenuItem label="Import Track…" onClick={addMenuAction(onAddTrack)} />
                <MenuItem label="Add Empty Row" onClick={addMenuAction(onAddEmptyTrack)} />
              </div>
            )}
          </div>

        </>)}

      </div>{/* end left cluster */}

      {tracks.length > 0 && (<>
        <div className="w-px h-4 bg-surface-border shrink-0" />

        {/* Session name — double-click to rename */}
        {renamingSession ? (
          <input
            ref={renameInputRef}
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') setRenamingSession(false)
            }}
            className="w-40 h-6 px-1.5 text-[11px] text-gray-200 border rounded outline-none bg-surface-base border-accent shrink-0"
            placeholder="Session name"
          />
        ) : (
          <span className="flex items-center gap-1 shrink-0">
            <span
              className="text-[11px] text-gray-400 truncate cursor-default select-none"
              onDoubleClick={startRename}
              title="Double-click to rename"
            >
              <span className="text-gray-500">Session:</span> {sessionName}
            </span>
            <button
              onClick={startRename}
              className="text-gray-500 transition-colors hover:text-gray-300"
              title="Rename session"
            >
              <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8.5 1.5l2 2L3 11H1V9L8.5 1.5z" />
              </svg>
            </button>
          </span>
        )}

        {/* Left spacer */}
        <div className="flex-1" />

        {/* Zoom — centred */}
        <div className="flex items-center gap-2 shrink-0" data-tour="zoom">
          <button
            onClick={onZoomOut}
            className="w-6 h-6 flex items-center justify-center text-[11px] text-gray-400 hover:text-gray-200 bg-surface-hover hover:bg-surface-border border border-surface-border rounded transition-colors"
            title="Zoom out"
          >−</button>
          <input
            type="range"
            min={0} max={100} step={0.5}
            value={Math.log(zoom / 0.1) / Math.log(2000) * 100}
            onChange={(e) => setZoom(0.1 * Math.pow(2000, Number(e.target.value) / 100))}
            onMouseUp={(e) => (e.target as HTMLInputElement).blur()}
            className="h-1 rounded-full appearance-none w-60 bg-surface-hover cursor-ew-resize accent-accent"
            title={`Zoom: ${zoom.toFixed(0)}`}
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          />
          <button
            onClick={onZoomIn}
            className="w-6 h-6 flex items-center justify-center text-[11px] text-gray-400 hover:text-gray-200 bg-surface-hover hover:bg-surface-border border border-surface-border rounded transition-colors"
            title="Zoom in"
          >+</button>
          <button
            onClick={onFitToWindow}
            className="h-6 flex items-center justify-center text-[11px] text-gray-400 hover:text-gray-200 px-2 bg-surface-hover hover:bg-surface-border border border-surface-border rounded transition-colors"
            title="Fit project to window"
          >fit</button>
          <button
            onClick={onFocusPlayhead}
            className="h-6 flex items-center justify-center text-[11px] text-gray-400 hover:text-gray-200 px-2 bg-surface-hover hover:bg-surface-border border border-surface-border rounded transition-colors"
            title="Focus on playhead"
          >focus</button>
          <div className="w-px h-4 bg-surface-border" />
          <button
            onClick={() => setShortcutsOpen(true)}
            className="h-6 flex items-center justify-center text-[11px] text-gray-400 hover:text-gray-200 px-2 bg-surface-hover hover:bg-surface-border border border-surface-border rounded transition-colors"
            title="Keyboard shortcuts (?)"
          >shortcuts</button>
          <button
            onClick={onToggleLibrary}
            className={`h-6 flex items-center justify-center text-[11px] px-2 border rounded transition-colors ${
              libraryOpen
                ? 'text-accent bg-accent/10 border-accent/30 hover:bg-accent/20'
                : 'text-gray-400 hover:text-gray-200 bg-surface-hover hover:bg-surface-border border-surface-border'
            }`}
            title={libraryOpen ? 'Hide library' : 'Show library'}
          >library</button>
        </div>

      </>)}

      <KeyboardShortcuts open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  )
}

function MenuItem({ label, shortcut, onClick, highlight }: {
  label: string; shortcut?: string; onClick: () => void; highlight?: boolean
}): JSX.Element {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center justify-between px-3 py-1.5 text-[11px] hover:bg-surface-hover transition-colors text-left ${
        highlight ? 'text-accent' : 'text-gray-300'
      }`}
    >
      <span>{label}</span>
      {shortcut && <span className="text-gray-500 text-[10px]">{shortcut}</span>}
    </button>
  )
}

// Hover-reveal nested menu (matches the "Open" flyout style). Groups low-frequency
// File actions so the top level stays short.
function Submenu({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] text-gray-300 hover:bg-surface-hover transition-colors text-left">
        <span>{label}</span>
        <svg className="w-3 h-3 text-gray-500" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 2l4 3-4 3" />
        </svg>
      </button>
      {open && (
        <div className="absolute left-full top-0 z-[210] py-1 w-56 rounded border shadow-xl bg-surface-panel border-surface-border text-[11px]">
          {children}
        </div>
      )}
    </div>
  )
}

function Divider(): JSX.Element {
  return <div className="h-px my-1 bg-surface-border" />
}
