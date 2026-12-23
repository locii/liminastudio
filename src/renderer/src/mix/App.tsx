import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { TransportBar } from './components/TransportBar'
import { Timeline } from './components/Timeline'
import { MasterChannel } from './components/MasterChannel'
import { BottomTransport } from './components/BottomTransport'
import { PropertiesPanel } from './components/PropertiesPanel'
import { ExportDialog } from './components/ExportDialog'
import { ImportDialog } from './components/ImportDialog'
import { TracklistPDFDialog } from './components/TracklistPDFDialog'
import { ToastContainer } from './components/Toast'
import { LibraryDock } from './components/LibraryDock'
import { GlobalControls } from '../GlobalControls'
import { WorkspaceSwitcher } from '../WorkspaceSwitcher'
import { useUIStore } from '../uiStore'
import { requestNavigate } from '../navigate'
import { GuidedTour } from '../ui/GuidedTour'
import { MIX_STEPS } from './tourSteps'
import { useSessionStore } from './store/sessionStore'
import { useClipHealing } from './hooks/useClipHealing'
import { useMixShortcuts } from './hooks/useMixShortcuts'
import { useSessionFiles } from './hooks/useSessionFiles'
import { addTracksFromFiles, exportWaveformData, matchLoudness, rebuildAllWaveforms, syncAllMfb } from './lib/mixActions'
import { WarmupBar } from './components/WarmupBar'
import { useToastStore } from './store/toastStore'
import { useUpdaterStore } from './store/updaterStore'
import { audioEngine } from './audio/audioEngine'
import { requestReplaceMix } from '../openGuard'
import { markTriedMix } from '../OnboardingWizard'
import { isEditableFocused } from '../isEditableFocused'
import { ReadyCheckDialog } from '../ReadyCheckDialog'
import { ConfirmDialog } from '../ui/Dialog'

export default function App(): JSX.Element {
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<'wav' | 'mp3'>('wav')
  const [pdfOpen, setPdfOpen] = useState(false)
  const [readyCheckOpen, setReadyCheckOpen] = useState(false)
  // Snapshot the clips when the check opens (Mix App doesn't subscribe to clips).
  const readyCheckItems = useMemo(
    () => (readyCheckOpen
      ? useSessionStore.getState().clips.map((c) => ({ filePath: c.filePath, label: c.fileName.replace(/\.[^.]+$/, '') }))
      : []),
    [readyCheckOpen],
  )
  const [importOpen, setImportOpen] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  const mixOpenLibraryOnMount = useUIStore((s) => s.mixOpenLibraryOnMount)
  const setMixOpenLibraryOnMount = useUIStore((s) => s.setMixOpenLibraryOnMount)
  const [libraryDockOpen, setLibraryDockOpen] = useState(false)

  // Entering Mix Mode (any path) retires the "try these next" card.
  useEffect(() => { markTriedMix() }, [])

  useEffect(() => {
    if (mixOpenLibraryOnMount) {
      setLibraryDockOpen(true)
      setMixOpenLibraryOnMount(false)
    }
  }, [mixOpenLibraryOnMount, setMixOpenLibraryOnMount])
  const fitToWindowRef = useRef<(() => void) | null>(null)
  const scrollToPlayheadRef = useRef<(() => void) | null>(null)
  const focusPlayheadRef = useRef<(() => void) | null>(null)
  const zoomByRef = useRef<((factor: number) => void) | null>(null)

  const { undo, redo, removeClip, addEmptyTrack, newSession } = useSessionStore.getState()
  const isDirty = useSessionStore((s) => s.isDirty)
  const currentFilePath = useSessionStore((s) => s.currentFilePath)
  const toast = useToastStore((s) => s.add)
  const { setDownloading, setReady } = useUpdaterStore()
  const setSurface = useUIStore((s) => s.setSurface)

  // Prevent buttons from stealing keyboard focus on mouse click so Space/shortcuts
  // always reach the document-level handler rather than activating the last clicked button.
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (e.target instanceof HTMLButtonElement) e.preventDefault()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // The persistent global "?" dispatches this — open Mix's guided tour.
  useEffect(() => {
    const handler = (): void => setTourOpen(true)
    window.addEventListener('app:start-tour', handler)
    return () => window.removeEventListener('app:start-tour', handler)
  }, [])

  useClipHealing()

  // Mix opens straight into an empty session (no welcome splash) when nothing is
  // loaded, so you can start dragging tracks in immediately.
  useEffect(() => {
    if (useSessionStore.getState().tracks.length === 0) newSession()
  }, [newSession])

  // Sync window title
  useEffect(() => {
    const base = 'Limina Studio'
    const name = currentFilePath
      ? currentFilePath.split('/').pop()?.replace(/\.limina$/, '') ?? base
      : base
    window.electronAPI.setWindowTitle(isDirty ? `• ${name} — ${base}` : `${name} — ${base}`)
  }, [isDirty, currentFilePath])

  // Keep audio engine in sync with session state during playback
  useEffect(() => {
    let prevClips = useSessionStore.getState().clips
    let prevTracks = useSessionStore.getState().tracks
    return useSessionStore.subscribe((state) => {
      const clipsChanged = state.clips !== prevClips
      const tracksChanged = state.tracks !== prevTracks
      prevClips = state.clips
      prevTracks = state.tracks
      if (clipsChanged || tracksChanged) {
        // Immediate gain update for smooth volume slider response
        audioEngine.updateVolume(state.clips, state.tracks)
        // Full reschedule handles mute, fades, and automation correctly
        audioEngine.softReload(state.clips, state.tracks)
      }
    })
  }, [])

  const {
    warmup, saveProblems, cancelSave, saveAnyway,
    saveSession, saveAsProject, revertToBackup, openSession, loadRecentSession, openRecentSession,
    handleNewSession, handleCollect, handleExportZip, runImport,
  } = useSessionFiles()
  const openImport = useCallback(() => requestReplaceMix(() => setImportOpen(true)), [])
  const openExport = useCallback(() => { setExportFormat('wav'); setExportOpen(true) }, [])
  const showPlayhead = useCallback(() => scrollToPlayheadRef.current?.(), [])
  useMixShortcuts({ onSave: saveSession, onSaveAs: saveAsProject, onOpen: openSession, onExport: openExport, onShowPlayhead: showPlayhead })

  // ── File opened from OS (Limina Library or .limina double-click) ────────
  // Root stashes the path and switches to Mix; consume it here — on mount if a
  // path was queued before Mix existed, and live while Mix stays mounted.
  const pendingMixOpenPath = useUIStore((s) => s.pendingMixOpenPath)
  useEffect(() => {
    if (!pendingMixOpenPath) return
    useUIStore.getState().setPendingMixOpenPath(null)
    loadRecentSession(pendingMixOpenPath)
  }, [pendingMixOpenPath, loadRecentSession])

  useEffect(() => {
    return window.electronAPI.onMenuOpenRecent((filePath) => {
      openRecentSession(filePath)
    })
  }, [openRecentSession])

  useEffect(() => {
    return window.electronAPI.onUpdateDownloading((percent) => {
      setDownloading(percent)
    })
  }, [setDownloading])

  useEffect(() => {
    return window.electronAPI.onUpdateDownloaded((version) => {
      setReady(version)
      toast(`Update v${version} downloaded — will install on next launch`, 'info', 8000)
    })
  }, [toast, setReady])

  // ── App menu → renderer relay ────────────────────────────────────────────

  useEffect(() => {
    const unsubs = [
      window.electronAPI.onMenu('menu:save', () => saveSession()),
      window.electronAPI.onMenu('menu:open', () => openSession()),
      window.electronAPI.onMenu('menu:saveProject', () => saveAsProject()),
      window.electronAPI.onMenu('menu:revertBackup', () => revertToBackup()),
      window.electronAPI.onMenu('menu:import', () => openImport()),
      window.electronAPI.onMenu('menu:export', () => openExport()),
      window.electronAPI.onMenu('menu:exportPDF', () => setPdfOpen(true)),
      window.electronAPI.onMenu('menu:readyCheck', () => setReadyCheckOpen(true)),
      window.electronAPI.onMenu('menu:matchLoudness', () => { void matchLoudness() }),
      window.electronAPI.onMenu('menu:collect', () => handleCollect()),
      window.electronAPI.onMenu('menu:exportZip', () => handleExportZip()),
      // Menu-driven undo (Edit menu click, or Cmd+Z the keydown handler left
      // for a focused text field) — undo the text edit there, the session otherwise.
      window.electronAPI.onMenu('menu:undo', () => { if (isEditableFocused()) document.execCommand('undo'); else undo() }),
      window.electronAPI.onMenu('menu:redo', () => { if (isEditableFocused()) document.execCommand('redo'); else redo() }),
      window.electronAPI.onMenu('menu:addTrack', () => addTracksFromFiles()),
      window.electronAPI.onMenu('menu:deleteClip', () => {
        const { selectedClipId } = useSessionStore.getState()
        if (selectedClipId) removeClip(selectedClipId)
      }),
      window.electronAPI.onMenu('menu:rebuildWaveforms', () => rebuildAllWaveforms()),
      window.electronAPI.onMenu('menu:exportWaveformData', () => exportWaveformData()),
      window.electronAPI.onMenu('menu:syncMfbData', () => syncAllMfb()),
    ]
    return () => unsubs.forEach((u) => u())
  }, [saveSession, saveAsProject, openSession, openImport, openExport, revertToBackup, handleCollect, handleExportZip, undo, redo, removeClip])

  return (
    <div className="flex flex-col h-full text-gray-200 bg-surface-base">
      {/* macOS traffic-light drag region */}
      <div
        className="h-7 shrink-0 bg-surface-panel"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      />

      {/* App toolbar — consistent across all workspaces */}
      <div
        className="flex items-center justify-between px-3 h-10 border-b shrink-0 bg-surface-panel border-surface-border"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-2" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <button
            type="button"
            onClick={() => requestNavigate(() => setSurface('home'), 'home')}
            title="Back to Home"
            className="flex items-center justify-center w-6 h-6 text-gray-400 rounded border transition-colors bg-surface-hover hover:bg-surface-border border-surface-border"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" />
            </svg>
          </button>
          <WorkspaceSwitcher />
        </div>
        <GlobalControls />
      </div>

      <TransportBar
        onAddTrack={addTracksFromFiles}
        onAddEmptyTrack={addEmptyTrack}
        onExportMix={openExport}
        onExportPDF={() => setPdfOpen(true)}
        onNewSession={handleNewSession}
        onOpen={openSession}
        onImport={openImport}
        onSave={saveSession}
        onSaveAs={saveAsProject}
        onRevertBackup={revertToBackup}
        onCollect={handleCollect}
        onExportZip={handleExportZip}
        onRebuildWaveforms={rebuildAllWaveforms}
        onReadyCheck={() => setReadyCheckOpen(true)}
        onMatchLoudness={matchLoudness}
        onExportWaveformData={exportWaveformData}
        onOpenRecent={openRecentSession}
        onFitToWindow={() => fitToWindowRef.current?.()}
        onFocusPlayhead={() => focusPlayheadRef.current?.()}
        onZoomIn={() => zoomByRef.current?.(1.25)}
        onZoomOut={() => zoomByRef.current?.(1 / 1.25)}
        libraryOpen={libraryDockOpen}
        onToggleLibrary={() => setLibraryDockOpen((v) => !v)}
      />

      {warmup && warmup.total > 0 && <WarmupBar warmup={warmup} />}

      {/* Timeline + master channel side-by-side. Mix opens straight into an empty
          session (no welcome splash) — see the auto-init effect above. */}
      <div className="relative flex overflow-hidden flex-1 min-h-0">
        <Timeline fitToWindowRef={fitToWindowRef} scrollToPlayheadRef={scrollToPlayheadRef} focusPlayheadRef={focusPlayheadRef} zoomByRef={zoomByRef} />
        {!libraryDockOpen && <MasterChannel />}
        <LibraryDock open={libraryDockOpen} onOpenChange={setLibraryDockOpen} />
        <PropertiesPanel />
      </div>

      <BottomTransport />

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} defaultFormat={exportFormat} onReadyCheck={() => setReadyCheckOpen(true)} />
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} onImport={runImport} />
      <TracklistPDFDialog open={pdfOpen} onClose={() => setPdfOpen(false)} />
      <ReadyCheckDialog open={readyCheckOpen} onClose={() => setReadyCheckOpen(false)} subject="this mix" items={readyCheckItems} />

      {tourOpen && <GuidedTour steps={MIX_STEPS} onClose={() => setTourOpen(false)} />}

      {saveProblems && (
        <ConfirmDialog
          title="Save over the existing mix?"
          width="w-96"
          onClose={cancelSave}
          actions={[
            { label: 'Cancel', onClick: cancelSave },
            { label: 'Save anyway', tone: 'danger', onClick: saveAnyway },
          ]}
        >
          This session has <span className="text-red-300">{saveProblems}</span>. Saving now
          will overwrite the file with that degraded state. A timestamped backup is kept either
          way, but you may prefer to fix the clips first (missing files heal automatically once
          relinked).
        </ConfirmDialog>
      )}

      <ToastContainer />

    </div>
  )
}
