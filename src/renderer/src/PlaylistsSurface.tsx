import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useLibraryStore } from './library/store/libraryStore'
import type { SavedMix, MixSession } from './library/store/libraryStore'
import { PlaylistPanel } from './library/components/PlaylistPanel'
import { PropertiesPanel } from './library/components/PropertiesPanel'
import { MissingTrackPanel } from './library/components/MissingTrackPanel'
import { PlayerBar } from './library/components/PlayerBar'
import { SessionTransportBar } from './SessionTransportBar'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'
import { GlobalControls } from './GlobalControls'
import { MixDetail } from './collections/MixDetail'
import { SessionDetail } from './collections/SessionDetail'
import { Section, setSectionOpen, SidebarItem } from './collections/Sidebar'
import { TemplateDetail } from './collections/TemplateDetail'
import { PLAYLISTS_STEPS, SESSIONS_STEPS } from './collections/tourSteps'
import { GuidedTour } from './ui/GuidedTour'
import { useUIStore } from './uiStore'
import type { CollectionsView, SessionsSection } from './uiStore'
import { openInMix } from './openInMix'
import { requestOpen } from './openGuard'
import { requestNavigate } from './navigate'
import { buildTwoTrackMix, buildTwoTrackMixFromRecording, type MixItem } from './buildLiminaMix'
import { getMixEngine } from './library/lib/mixEngineSingleton'
import { materializeGroup } from './library/lib/mixSelection'
import { formatMinutes } from './ui/format'

const drag = { WebkitAppRegion: 'drag' } as React.CSSProperties
const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties

type CollSel =
  | { kind: 'playlist'; id: number }
  | { kind: 'template'; id: string }
  | { kind: 'session'; id: string }
  | { kind: 'mix'; filePath: string }

// Remembers the last-selected collection item across visits (and app restarts).
const LAST_SEL_KEY = 'collections-last-sel'

/** The sidebar section a given selection lives in — so we can re-open it when
 *  restoring / deep-linking a selection. */
function sectionLabelFor(sel: CollSel): string {
  switch (sel.kind) {
    case 'playlist': return 'Music for Breathwork Playlists'
    case 'template': return 'Session Templates'
    case 'session': return 'Recorded Sessions'
    case 'mix': return 'Recent Mixes'
  }
}

const SESSIONS_SECTION_LABELS: Record<SessionsSection, string> = {
  templates: 'Session Templates',
  recorded: 'Recorded Sessions',
  mixes: 'Recent Mixes',
}

/** Which view a selection belongs to. */
function viewFor(sel: CollSel): CollectionsView {
  return sel.kind === 'playlist' ? 'playlists' : 'sessions'
}

/**
 * The Playlists and Sessions workspaces (formerly one "Collections" screen).
 * Root remounts this per view (`key={collectionsView}`), so selection, tour and
 * sidebar state start fresh when switching between them.
 */
export function PlaylistsSurface(): JSX.Element {
  const view = useUIStore((s) => s.collectionsView)
  const setSurface = useUIStore((s) => s.setSurface)
  const userAccount = useLibraryStore((s) => s.userAccount)
  const playlists = useLibraryStore((s) => s.playlists)
  const setPlaylists = useLibraryStore((s) => s.setPlaylists)
  const files = useLibraryStore((s) => s.files)
  const savedMixes = useLibraryStore((s) => s.savedMixes)
  const systemPresets = useLibraryStore((s) => s.systemPresets)
  const loadSystemPresets = useLibraryStore((s) => s.loadSystemPresets)
  const mixSessions = useLibraryStore((s) => s.mixSessions)
  const deleteMix = useLibraryStore((s) => s.deleteMix)
  const deleteMixSession = useLibraryStore((s) => s.deleteMixSession)
  const loadMix = useLibraryStore((s) => s.loadMix)
  const loadSession = useLibraryStore((s) => s.loadSession)
  const enterMixMode = useLibraryStore((s) => s.enterMixMode)
  const selectPlaylist = useLibraryStore((s) => s.selectPlaylist)
  const selectedPlaylistId = useLibraryStore((s) => s.selectedPlaylistId)
  const selectedFileId = useLibraryStore((s) => s.selectedFileId)
  const selectedMissingTrackId = useLibraryStore((s) => s.selectedMissingTrackId)

  // Initial selection, in priority order: a "View in Sessions" deep-link, then
  // the selection from the last visit. Either way, force its sidebar section open
  // (set synchronously so the Section reads it when it first mounts, below).
  const [sel, setSel] = useState<CollSel | null>(() => {
    // Opened from the nav's Sessions menu: expand just that section.
    const focus = useUIStore.getState().sessionsFocusSection
    const focusLabel = focus && view === 'sessions' ? SESSIONS_SECTION_LABELS[focus] : null
    if (focusLabel) {
      for (const label of Object.values(SESSIONS_SECTION_LABELS)) setSectionOpen(label, label === focusLabel)
      useUIStore.setState({ sessionsFocusSection: null })
    }
    const pendingPlaylist = useUIStore.getState().pendingPlaylistId
    if (pendingPlaylist != null && view === 'playlists') {
      useUIStore.setState({ pendingPlaylistId: null })
      setSectionOpen('Music for Breathwork Playlists', true)
      return { kind: 'playlist', id: pendingPlaylist }
    }
    const pendingId = useUIStore.getState().collectionsPendingSessionId
    if (pendingId && view === 'sessions') { setSectionOpen('Recorded Sessions', true); return { kind: 'session', id: pendingId } }
    try {
      // Per-view memory; fall back to the old shared key from the Collections era.
      const raw = localStorage.getItem(`${LAST_SEL_KEY}:${view}`) ?? localStorage.getItem(LAST_SEL_KEY)
      if (raw) {
        const restored = JSON.parse(raw) as CollSel
        // When opened onto a specific section, only restore a selection in it.
        if (viewFor(restored) === view && (!focusLabel || sectionLabelFor(restored) === focusLabel)) {
          setSectionOpen(sectionLabelFor(restored), true)
          return restored
        }
      }
    } catch { /* ignore malformed */ }
    return null
  })
  const [query, setQuery] = useState('')
  const [recentMixes, setRecentMixes] = useState<string[]>([])
  const [opening, setOpening] = useState(false)
  const cancelledRef = useRef(false)
  const [tourOpen, setTourOpen] = useState(false)

  // Each view has its own tour. Anyone who finished the old combined
  // Collections tour has already seen both.
  const tourKey = `${view}-tour-completed`
  useEffect(() => {
    try {
      if (!localStorage.getItem(tourKey) && !localStorage.getItem('collections-tour-completed')) setTourOpen(true)
    } catch { /* noop */ }
  }, [tourKey])
  useEffect(() => {
    const handler = (): void => setTourOpen(true)
    window.addEventListener('app:start-tour', handler)
    return () => window.removeEventListener('app:start-tour', handler)
  }, [])
  const closeTour = useCallback(() => {
    setTourOpen(false)
    try { localStorage.setItem(tourKey, '1') } catch { /* noop */ }
  }, [tourKey])

  // Load MFB playlists when signed in
  useEffect(() => {
    if (!userAccount) { setPlaylists([]); return }
    window.electronAPI.getUserPlaylists().then(setPlaylists).catch(() => {})
  }, [userAccount, setPlaylists])

  // Load system presets when signed in
  useEffect(() => {
    if (userAccount) void loadSystemPresets()
  }, [userAccount, loadSystemPresets])

  // Load recent mix files
  useEffect(() => {
    window.electronAPI.getRecentSessions().then(setRecentMixes).catch(() => {})
  }, [])

  // Sync PlaylistPanel's store selection with our sel state
  useEffect(() => {
    if (sel?.kind === 'playlist') selectPlaylist(sel.id)
    else selectPlaylist(null)
  }, [sel, selectPlaylist])

  // Clear playlist selection on unmount
  useEffect(() => () => { useLibraryStore.getState().selectPlaylist(null) }, [])

  // Consume the deep-link so a later visit to Collections doesn't re-select it.
  useEffect(() => {
    if (view === 'sessions' && useUIStore.getState().collectionsPendingSessionId) {
      useUIStore.getState().setCollectionsPendingSessionId(null)
    }
  }, [view])

  // Remember the current selection so it's restored next time we visit.
  useEffect(() => {
    try {
      if (sel) localStorage.setItem(`${LAST_SEL_KEY}:${view}`, JSON.stringify(sel))
      else localStorage.removeItem(`${LAST_SEL_KEY}:${view}`)
    } catch { /* ignore */ }
  }, [sel, view])

  const matchedMfbIds = useMemo(
    () => new Set(files.filter((f) => f.mfbTrackId != null).map((f) => f.mfbTrackId as number)),
    [files],
  )

  const q = query.trim().toLowerCase()

  const filteredPlaylists = useMemo(() =>
    q ? playlists.filter((p) => p.title.toLowerCase().includes(q)) : playlists,
    [playlists, q])

  // Combine user templates + system presets into one "Templates" list
  const allTemplates = useMemo(() => [
    ...systemPresets.map((m) => ({ ...m, _system: true })),
    ...savedMixes.map((m) => ({ ...m, _system: false })),
  ], [systemPresets, savedMixes])

  const filteredTemplates = useMemo(() =>
    q ? allTemplates.filter((m) => m.name.toLowerCase().includes(q)) : allTemplates,
    [allTemplates, q])

  const filteredSessions = useMemo(() =>
    q ? mixSessions.filter((s) => s.name.toLowerCase().includes(q)) : mixSessions,
    [mixSessions, q])

  const filteredMixes = useMemo(() => {
    const mixes = recentMixes.map((p) => ({ filePath: p, name: p.split('/').pop()?.replace(/\.limina$/, '') ?? p }))
    return q ? mixes.filter((m) => m.name.toLowerCase().includes(q)) : mixes
  }, [recentMixes, q])


  const cancelOpen = useCallback(() => {
    cancelledRef.current = true
    setOpening(false)
  }, [])

  const openTemplateInMix = useCallback(async (mix: SavedMix & { _system?: boolean }) => {
    const st = useLibraryStore.getState()
    const byId = new Map(st.files.map((f) => [f.id, f]))
    const items: MixItem[] = []
    const used = new Set<string>()
    for (const item of mix.queue) {
      if (item.kind === 'track') {
        const f = byId.get(item.fileId)
        if (f?.filePath && !used.has(f.id)) { items.push({ file: f }); used.add(f.id) }
      } else {
        const ids = materializeGroup(item.tags, item.matchMode, item.feel, item.durationMin != null ? 300 : 15, used)
        const targetMs = (item.durationMin ?? 0) * 60000
        let accMs = 0
        for (const id of ids) {
          if (item.durationMin != null && accMs >= targetMs) break
          const f = byId.get(id)
          if (!f?.filePath || used.has(f.id)) continue
          items.push({ file: f }); used.add(f.id); accMs += (f.duration || 0) * 1000
        }
      }
    }
    if (items.length === 0) return
    cancelledRef.current = false
    setOpening(true)
    try {
      const built = await buildTwoTrackMix(items)
      if (!cancelledRef.current) requestOpen('mix', () => openInMix(JSON.stringify(built)))
    } finally { setOpening(false) }
  }, [])

  const openSessionInMix = useCallback(async (session: MixSession) => {
    const byId = new Map(useLibraryStore.getState().files.map((f) => [f.id, f]))
    const pairs = session.played
      .map((p) => {
        const file = byId.get(p.fileId)
        return file?.filePath ? { item: { file, title: p.title, artist: p.artist } as MixItem, played: p } : null
      })
      .filter((x): x is { item: MixItem; played: (typeof session.played)[number] } => x !== null)
    if (pairs.length === 0) return
    cancelledRef.current = false
    setOpening(true)
    try {
      const built = await buildTwoTrackMixFromRecording(
        pairs.map((x) => x.item),
        pairs.map((x) => x.played),
      )
      if (!cancelledRef.current) requestOpen('mix', () => openInMix(JSON.stringify(built)))
    } finally { setOpening(false) }
  }, [])

  const openMixFile = useCallback(async (filePath: string) => {
    cancelledRef.current = false
    setOpening(true)
    try {
      const result = await window.electronAPI.openRecentSession(filePath)
      if (result && !cancelledRef.current) requestOpen('mix', () => openInMix(result.json, { filePath: result.filePath }))
    } finally { setOpening(false) }
  }, [])

  const openSessionInSessionMode = useCallback((session: MixSession) => {
    requestNavigate(() => {
      loadSession(session.id)
      const e = getMixEngine()
      e.xfadeMs = session.skeleton.mixFadeMs
      e.play()
      enterMixMode()
      setSurface('library')
    }, 'session')
  }, [loadSession, enterMixMode, setSurface])

  const openTemplateInSessionMode = useCallback((mix: SavedMix) => {
    requestNavigate(() => {
      requestOpen('session', () => {
        loadMix(mix.id)
        enterMixMode()
        setSurface('library')
      })
    }, 'session')
  }, [loadMix, enterMixMode, setSurface])


  const selTemplate = useMemo(() =>
    sel?.kind === 'template' ? allTemplates.find((m) => m.id === sel.id) ?? null : null,
    [sel, allTemplates])

  const selSession = useMemo(() =>
    sel?.kind === 'session' ? mixSessions.find((s) => s.id === sel.id) ?? null : null,
    [sel, mixSessions])

  const selMixPath = sel?.kind === 'mix' ? sel.filePath : null

  return (
    <div className="flex flex-col h-full text-gray-200 bg-surface-base">
      <div className="h-7 shrink-0 bg-surface-panel" style={drag} />

      <div className="flex items-center justify-between h-10 px-3 border-b shrink-0 bg-surface-panel border-surface-border" style={drag}>
        <div className="flex items-center gap-2" style={noDrag}>
          <button type="button" onClick={() => setSurface('home')} title="Back to Home"
            className="flex items-center justify-center w-6 h-6 text-gray-400 transition-colors border rounded bg-surface-hover hover:bg-surface-border border-surface-border">
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" />
            </svg>
          </button>
          <WorkspaceSwitcher />
        </div>
        <div className="flex items-center gap-2" style={noDrag}>
          <GlobalControls />
        </div>
      </div>

      {/* Collections body */}
      <div className="flex flex-1 min-h-0">
        {/* Left: grouped index */}
        <div className="flex flex-col w-64 min-h-0 border-r shrink-0 border-surface-border">
          {/* Filter */}
          <div data-tour="collections-filter" className="flex items-center gap-1.5 px-2 py-1.5 border-b border-surface-border shrink-0 bg-surface-panel">
            <svg className="w-3 h-3 text-gray-500 shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="5" cy="5" r="3.5" /><path d="M8 8l2.5 2.5" />
            </svg>
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={view === 'playlists' ? 'Filter playlists…' : 'Filter sessions…'}
              className="flex-1 min-w-0 bg-transparent text-[11px] text-gray-300 placeholder-gray-700 outline-none" />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="text-gray-500 hover:text-gray-400 shrink-0">
                <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2 2l8 8M10 2l-8 8" /></svg>
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto bg-surface-panel">
            {/* MFB Playlists — the whole Playlists view, so always expanded */}
            {view === 'playlists' && (
              <div data-tour="collections-playlists">
                <Section label="Music for Breathwork Playlists" count={filteredPlaylists.length} defaultOpen>
                  {!userAccount ? (
                    <p className="px-3 pb-2 text-[10px] text-gray-500">Sign in to see your playlists.</p>
                  ) : filteredPlaylists.length === 0 ? (
                    <p className="px-3 pb-2 text-[10px] text-gray-500">No playlists found.</p>
                  ) : filteredPlaylists.map((p) => {
                    const total = p.trackIds?.length ?? 0
                    const present = (p.trackIds ?? []).filter((id) => matchedMfbIds.has(id)).length
                    return (
                      <SidebarItem key={p.id} label={p.title} sub={`${present}/${total} tracks`}
                        active={sel?.kind === 'playlist' && sel.id === p.id}
                        onClick={() => setSel({ kind: 'playlist', id: p.id })} />
                    )
                  })}
                </Section>
              </div>
            )}

            {/* Session Templates */}
            {view === 'sessions' && (!q || filteredTemplates.length > 0) && (
              <div data-tour="collections-templates">
                <Section label="Session Templates" count={filteredTemplates.length} defaultOpen={false}>
                  {filteredTemplates.length === 0 ? (
                    <p className="px-3 pb-2 text-[10px] text-gray-500">No templates saved yet.</p>
                  ) : filteredTemplates.map((m) => (
                    <SidebarItem key={m.id} label={m.name}
                      sub={`${m.queue.length} queue item${m.queue.length !== 1 ? 's' : ''}${m._system ? ' · system' : ''}`}
                      active={sel?.kind === 'template' && sel.id === m.id}
                      onClick={() => setSel({ kind: 'template', id: m.id })} />
                  ))}
                </Section>
              </div>
            )}

            {/* Recorded Sessions */}
            {view === 'sessions' && (!q || filteredSessions.length > 0) && (
              <div data-tour="collections-sessions">
                <Section label="Recorded Sessions" count={filteredSessions.length} defaultOpen={false}>
                  {filteredSessions.length === 0 ? (
                    <p className="px-3 pb-2 text-[10px] text-gray-500">No sessions recorded yet.</p>
                  ) : filteredSessions.map((s) => (
                    <SidebarItem key={s.id} label={s.name}
                      sub={`${new Date(s.startedAt).toLocaleDateString()} · ${formatMinutes(s.durationMs)} · ${s.played.length} tracks`}
                      active={sel?.kind === 'session' && sel.id === s.id}
                      onClick={() => setSel({ kind: 'session', id: s.id })} />
                  ))}
                </Section>
              </div>
            )}

            {/* Recent Mixes */}
            {view === 'sessions' && (!q || filteredMixes.length > 0) && (
              <div data-tour="collections-mixes">
                <Section label="Recent Mixes" count={filteredMixes.length} defaultOpen={false}>
                  {filteredMixes.length === 0 ? (
                    <p className="px-3 pb-2 text-[10px] text-gray-500">No recent mixes.</p>
                  ) : filteredMixes.map(({ filePath, name }) => (
                    <SidebarItem key={filePath} label={name}
                      sub={filePath.replace(/^.*\/([^/]+\/[^/]+)$/, '…/$1')}
                      active={sel?.kind === 'mix' && sel.filePath === filePath}
                      onClick={() => setSel({ kind: 'mix', filePath })} />
                  ))}
                </Section>
              </div>
            )}
          </div>
        </div>

        {/* Right: detail panel + selected-track panel */}
        <div data-tour="collections-detail" className="flex flex-1 min-w-0">
          <div className="flex flex-1 min-w-0">
            {sel?.kind === 'playlist' ? (
              selectedPlaylistId !== null ? <PlaylistPanel /> : null
            ) : sel?.kind === 'template' && selTemplate ? (
              <TemplateDetail
                mix={selTemplate}
                opening={opening}
                onOpenInMix={() => openTemplateInMix(selTemplate)}
                onOpenInSession={() => openTemplateInSessionMode(selTemplate)}
                onDelete={() => { deleteMix(selTemplate.id); setSel(null) }}
                onCancelOpen={cancelOpen}
              />
            ) : sel?.kind === 'session' && selSession ? (
              <SessionDetail
                session={selSession}
                opening={opening}
                onLoadPlay={() => openSessionInSessionMode(selSession)}
                onOpenInMix={() => openSessionInMix(selSession)}
                onDelete={() => { deleteMixSession(selSession.id); setSel(null) }}
                onCancelOpen={cancelOpen}
              />
            ) : sel?.kind === 'mix' && selMixPath ? (
              <MixDetail
                filePath={selMixPath}
                opening={opening}
                onOpen={() => openMixFile(selMixPath)}
                onCancelOpen={cancelOpen}
              />
            ) : (
              <div className="flex flex-1 items-center justify-center text-[11px] text-gray-500 select-none">
                {view === 'playlists' ? 'Select a playlist' : 'Select a template, recorded session or mix'}
              </div>
            )}
          </div>
          {(selectedFileId || selectedMissingTrackId != null) && (
            <div className="border-l w-96 shrink-0 border-surface-border">
              {selectedFileId ? <PropertiesPanel /> : <MissingTrackPanel key={selectedMissingTrackId} />}
            </div>
          )}
        </div>
      </div>

      <PlayerBar />
      <SessionTransportBar />
      {tourOpen && <GuidedTour steps={view === 'playlists' ? PLAYLISTS_STEPS : SESSIONS_STEPS} onClose={closeTour} />}
    </div>
  )
}
