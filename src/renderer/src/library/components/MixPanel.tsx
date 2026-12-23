import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLibraryStore } from '../store/libraryStore'
import { MixCueEditorModal } from './MixCueEditorModal'
import { PropertiesPanel } from './PropertiesPanel'
import { GuidedTour } from '../../ui/GuidedTour'
import { ConfirmDialog } from '../../ui/Dialog'
import { isDialogOpen } from '../../useDialog'
import { markTriedSession } from '../../OnboardingWizard'
import { SESSION_STEPS, PRO_TOUR_STEP_IDS } from './sessionTourSteps'
import { getMixEngine } from '../lib/mixEngineSingleton'
import { useOpenSessionInMix } from '../hooks/useOpenSessionInMix'
import { useSessionAccess } from '../hooks/useSessionAccess'
import { useSessionRecorder } from '../hooks/useSessionRecorder'
import { NowPlayingDeck } from './session/NowPlayingDeck'
import { PoolPanel } from './session/PoolPanel'
import { ProUpsell } from './session/ProUpsell'
import { QueuePanel } from './session/QueuePanel'
import { SessionHeader } from './session/SessionHeader'
import { SessionTransport } from './session/SessionTransport'

/** Session Mode: play a live, crossfading mix. The engine outlives this
 *  component (see mixEngineSingleton), so leaving the screen doesn't stop it. */
export function MixPanel(): JSX.Element {
  const files = useLibraryStore((s) => s.files)
  const mixTags = useLibraryStore((s) => s.mixTags)
  const mixMatchMode = useLibraryStore((s) => s.mixMatchMode)
  const mixFadeMs = useLibraryStore((s) => s.mixFadeMs)
  const selectedFileId = useLibraryStore((s) => s.selectedFileId)
  const updateFile = useLibraryStore((s) => s.updateFile)
  const setPreview = useLibraryStore((s) => s.setPreview)
  const loadSystemPresets = useLibraryStore((s) => s.loadSystemPresets)
  const playlists = useLibraryStore((s) => s.playlists)
  const setPlaylists = useLibraryStore((s) => s.setPlaylists)
  const userAccount = useLibraryStore((s) => s.userAccount)
  const queueEmpty = useLibraryStore((s) => s.mixQueue.length === 0)
  const isRecording = useLibraryStore((s) => s.recording !== null)
  // Not the whole mixPlayback object: it changes ~15 times a second (see NowPlaying).
  const playing = useLibraryStore((s) => s.mixPlayback.playing)
  const engineCurrent = useLibraryStore((s) => s.mixPlayback.current)
  const { isPro } = useSessionAccess()

  const [loadSel, setLoadSel] = useState('')
  const recorder = useSessionRecorder(isRecording)
  const openMix = useOpenSessionInMix(loadSel.startsWith('ses:') ? loadSel.slice(4) : null)
  const [upsellOpen, setUpsellOpen] = useState(false)
  const openUpsell = useCallback(() => setUpsellOpen(true), [])

  // Entering Session Mode (any path) retires the "try these next" card.
  useEffect(() => { markTriedSession() }, [])

  // Tracks that match the chosen tags. The Feel EQ only sorts them.
  const pool = useMemo(() => files.filter((f) => {
    if (!f.filePath) return false
    if (mixTags.length === 0) return true
    return mixMatchMode === 'all'
      ? mixTags.every((t) => f.tags.includes(t))
      : mixTags.some((t) => f.tags.includes(t))
  }), [files, mixTags, mixMatchMode])
  const canPlay = pool.length > 0 || !queueEmpty

  // Keep the engine's crossfade length in sync with the slider.
  useEffect(() => {
    const e = getMixEngine()
    e.xfadeMs = mixFadeMs
    e.retimeActiveFade(mixFadeMs) // if a crossfade is in progress, re-time it live
  }, [mixFadeMs])

  // Fetch playlists here too (sidebar/FolderPanel is hidden in mix mode).
  useEffect(() => {
    if (!userAccount || playlists.length > 0) return
    window.electronAPI.getUserPlaylists().then(setPlaylists).catch(() => {})
  }, [userAccount, playlists.length, setPlaylists])

  // Curated system presets are served from MFB; fetch once signed in.
  useEffect(() => {
    if (userAccount) void loadSystemPresets()
  }, [userAccount, loadSystemPresets])

  // The library's copy of the playing track: the engine holds a snapshot from
  // when it loaded, before its waveform arrived.
  const cur = useMemo(() => {
    const id = engineCurrent?.id
    if (!id) return null
    return files.find((f) => f.id === id) ?? engineCurrent
  }, [files, engineCurrent])
  useEffect(() => {
    if (!cur || cur.peaks.length > 0) return
    window.electronAPI.getLibraryPeaks(cur.filePath, 900).then((p) => updateFile(cur.id, { peaks: p })).catch(() => {})
  }, [cur, updateFile])

  // Track open in the cue editor.
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = useMemo(() => (selectedId ? files.find((f) => f.id === selectedId) ?? null : null), [files, selectedId])

  // Guided tour for Session Mode — auto-shown on first entry, replayable via the ? button.
  // Free users skip the Pro-only steps (record, load, templates, export).
  const tourSteps = useMemo(
    () => isPro ? SESSION_STEPS : SESSION_STEPS.filter((s) => !PRO_TOUR_STEP_IDS.has(s.id)),
    [isPro]
  )
  const [tourOpen, setTourOpen] = useState(false)
  useEffect(() => {
    try {
      if (!localStorage.getItem('session-tour-completed')) setTourOpen(true)
    } catch { /* noop */ }
  }, [])
  // The standard top-right "?" (in the toolbar) dispatches this — open the
  // session-mode tour for this workspace.
  useEffect(() => {
    const handler = (): void => setTourOpen(true)
    window.addEventListener('app:start-tour', handler)
    return () => window.removeEventListener('app:start-tour', handler)
  }, [])
  const closeTour = useCallback(() => {
    setTourOpen(false)
    try { localStorage.setItem('session-tour-completed', '1') } catch { /* noop */ }
  }, [])

  // Keyboard shortcuts: Space = play/pause, ArrowRight = next track.
  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      if (isDialogOpen()) return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement).isContentEditable) return
      if (e.key === ' ') { e.preventDefault(); getMixEngine().toggle() }
      else if (e.key === 'ArrowRight') { e.preventDefault(); getMixEngine().next() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // Preview-while-playing guard: confirm before previewing a pool track while
  // session playback is active (two audio sources would collide).
  const [previewPending, setPreviewPending] = useState<{ fileId: string; queue: string[] } | null>(null)

  const handlePreviewRequest = useCallback((fileId: string | null, queue: string[]): void => {
    if (fileId && playing) {
      setPreviewPending({ fileId, queue })
    } else {
      setPreview(fileId, queue)
    }
  }, [playing, setPreview])

  const confirmPreview = useCallback((): void => {
    if (!previewPending) return
    getMixEngine().stop()
    setPreview(previewPending.fileId, previewPending.queue)
    setPreviewPending(null)
  }, [previewPending, setPreview])

  return (
    <div className="flex flex-col flex-1 min-w-0 bg-surface-base">
      <SessionHeader recorder={recorder} openMix={openMix} loadSel={loadSel} onLoadSel={setLoadSel} hasCurrent={cur !== null} onUpsell={openUpsell} />

      <div className="flex flex-1 min-h-0">
        <div className="flex flex-col flex-1 min-w-0 min-h-0">
          <NowPlayingDeck cur={cur} onSelect={setSelectedId} />
          <QueuePanel openMix={openMix} poolSize={pool.length} selectedId={selectedId} onSelect={setSelectedId} />
        </div>

        {/* A track's details take the pool's place, so it stays two columns. */}
        {selectedFileId ? (
          <div className="flex flex-col min-h-0 w-96 shrink-0 bg-surface-panel">
            <PropertiesPanel />
          </div>
        ) : (
          <PoolPanel pool={pool} selectedId={selectedId} onSelect={setSelectedId} onPreview={handlePreviewRequest} onUpsell={openUpsell} />
        )}
      </div>

      <SessionTransport recorder={recorder} canPlay={canPlay} onUpsell={openUpsell} />

      {selected && (
        <MixCueEditorModal
          key={selected.id}
          file={selected}
          onSave={(updates) => updateFile(selected.id, updates)}
          onClose={() => setSelectedId(null)}
        />
      )}

      {/* Confirm: preview a track while session is playing */}
      {previewPending && (
        <ConfirmDialog
          title="Preview while playing?"
          onClose={() => setPreviewPending(null)}
          actions={[
            { label: 'Cancel', onClick: () => setPreviewPending(null) },
            { label: 'Preview', tone: 'primary', onClick: confirmPreview },
          ]}
        >
          This will stop the current session and preview the selected track.
        </ConfirmDialog>
      )}

      {tourOpen && <GuidedTour steps={tourSteps} onClose={closeTour} />}
      {upsellOpen && <ProUpsell onClose={() => setUpsellOpen(false)} />}
    </div>
  )
}
