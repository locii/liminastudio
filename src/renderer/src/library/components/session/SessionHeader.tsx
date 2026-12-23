import { useCallback, useEffect, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import { ReadyCheckDialog } from '../../../ReadyCheckDialog'
import type { ReadyCheckItem } from '../../../ReadyCheckDialog'
import { CloseButton } from '../../../ui/CloseButton'
import { formatClock } from '../../../ui/format'
import type { OpenSessionInMix } from '../../hooks/useOpenSessionInMix'
import type { SessionRecorder } from '../../hooks/useSessionRecorder'
import { useSessionAccess } from '../../hooks/useSessionAccess'
import { queuedFiles } from '../../lib/sessionQueue'
import { viewInSessions } from '../../lib/viewInSessions'
import { LockIcon } from './ProUpsell'
import { SessionMenu } from './SessionMenu'

interface Props {
  recorder: SessionRecorder
  openMix: OpenSessionInMix
  /** What "Load…" last loaded: "sys:", "tpl:" or "ses:" plus an id, or "". */
  loadSel: string
  onLoadSel: (value: string) => void
  /** Something is playing or paused in the session. */
  hasCurrent: boolean
  onUpsell: () => void
}

/** Session Mode's top bar: the session's name or recording steps, then loading and saving. */
export function SessionHeader({ recorder, openMix, loadSel, onLoadSel, hasCurrent, onUpsell }: Props): JSX.Element {
  const { isPro, isAdmin } = useSessionAccess()
  const mixQueue = useLibraryStore((s) => s.mixQueue)
  const recording = useLibraryStore((s) => s.recording)
  const justLoaded = useLibraryStore((s) => s.justLoaded)
  const savedMixes = useLibraryStore((s) => s.savedMixes)
  const mixSessions = useLibraryStore((s) => s.mixSessions)
  const systemPresets = useLibraryStore((s) => s.systemPresets)
  const loadMix = useLibraryStore((s) => s.loadMix)
  const loadSession = useLibraryStore((s) => s.loadSession)
  const deleteMix = useLibraryStore((s) => s.deleteMix)
  const deleteMixSession = useLibraryStore((s) => s.deleteMixSession)
  const loadSystemPresets = useLibraryStore((s) => s.loadSystemPresets)

  // Snapshotted when the check opens: what the session will actually play.
  const [readyCheck, setReadyCheck] = useState<ReadyCheckItem[] | null>(null)
  const openReadyCheck = (): void => {
    setReadyCheck(queuedFiles().map((f) => ({ filePath: f.filePath, label: f.trackTitle || f.fileName })))
  }

  const handleLoadSelection = useCallback((value: string) => {
    onLoadSel(value)
    // Templates ("tpl:") and system presets ("sys:") both resolve via loadMix.
    if (value.startsWith('tpl:') || value.startsWith('sys:')) loadMix(value.slice(4))
    else if (value.startsWith('ses:')) loadSession(value.slice(4))
  }, [loadMix, loadSession, onLoadSel])
  const deleteLoadSelection = useCallback(async () => {
    if (loadSel.startsWith('tpl:')) deleteMix(loadSel.slice(4))
    else if (loadSel.startsWith('ses:')) deleteMixSession(loadSel.slice(4))
    else if (loadSel.startsWith('sys:')) {
      // System presets carry a `srv_<serverId>` id; admins delete them on MFB.
      const serverId = Number(loadSel.slice(4).replace('srv_', ''))
      if (Number.isFinite(serverId)) {
        try { await window.electronAPI.deleteSystemPreset(serverId); await loadSystemPresets() }
        catch (e) { console.error('[deleteSystemPreset] failed', e) }
      }
    }
    onLoadSel('')
  }, [loadSel, deleteMix, deleteMixSession, loadSystemPresets, onLoadSel])

  return (
    <div className="flex items-center px-4 border-b h-11 shrink-0 bg-surface-panel border-surface-border">
      {/* LEFT: session name (always visible) / inline save form when saving */}
      <div className="flex items-center flex-1 min-w-0 gap-2">
        {recorder.step === 'naming' ? (
          /* Step 1: name before recording starts */
          <span className="flex items-center gap-2">
            <input
              autoFocus
              value={recorder.name}
              onChange={(e) => recorder.setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') recorder.start()
                if (e.key === 'Escape') recorder.cancelNaming()
              }}
              placeholder="Session name…"
              className="w-44 h-6 px-1.5 text-xs text-gray-200 border rounded outline-none bg-surface-base border-accent shrink-0"
            />
            <button type="button"
              onClick={recorder.start}
              className="text-[10px] text-accent hover:text-accent/80 transition-colors">
              Start
            </button>
            <button type="button" onClick={recorder.cancelNaming}
              className="text-[10px] text-gray-500 hover:text-gray-400 transition-colors">
              Cancel
            </button>
          </span>
        ) : recorder.step === 'recording' ? (
          /* Step 2: actively recording — show name + elapsed */
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse shrink-0" />
            <span className="text-xs text-gray-300 truncate max-w-[160px]">{recorder.name || 'Recording…'}</span>
            <RecordingTime />
          </span>
        ) : recorder.step === 'confirming' ? (
          /* Step 3: confirm save after stopping */
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-red-500 rounded-full shrink-0" />
            <span className="text-xs text-gray-300 truncate max-w-[160px]">{recorder.name || 'Recording'}</span>
            <span className="text-[10px] text-gray-500">—</span>
            <button type="button"
              disabled={!recording?.trackCount}
              onClick={recorder.save}
              className="text-[10px] text-accent hover:text-accent/80 disabled:opacity-40 transition-colors">
              Save
            </button>
            <button type="button" onClick={recorder.keepRecording}
              className="text-[10px] text-gray-500 hover:text-gray-400 transition-colors">
              Keep recording
            </button>
            <button type="button" onClick={recorder.discard}
              className="text-[10px] text-gray-500 hover:text-red-400 transition-colors">
              Discard
            </button>
          </span>
        ) : recorder.saved ? (
          /* Just saved a recording — persistent chip linking to Sessions */
          <span className="flex items-center min-w-0 gap-2">
            <span className="w-2 h-2 rounded-full bg-accent shrink-0" />
            <span className="text-xs text-gray-300 truncate">
              Saved <span className="text-gray-400">&lsquo;{recorder.saved.name}&rsquo;</span>
            </span>
            <button type="button" onClick={() => viewInSessions(recorder.saved?.id ?? '')}
              className="text-[10px] text-accent hover:text-accent/80 transition-colors shrink-0 whitespace-nowrap">
              View in Sessions →
            </button>
            <CloseButton onClick={recorder.dismissSaved} label="Dismiss" size="w-3 h-3" />
          </span>
        ) : (
          <SessionName loadSel={loadSel} />
        )}
      </div>

      {/* RIGHT: all controls */}
      <div className="flex items-center gap-3">
        {justLoaded && (
          openMix.opening ? (
            <span className="flex items-center gap-1.5">
              <span className="flex items-center gap-1 px-2 py-0.5 text-[10px] rounded border border-accent/30 text-accent/60">
                <svg className="w-2.5 h-2.5 animate-spin shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 1v2M6 9v2M1 6h2M9 6h2" /></svg>
                Opening…
              </span>
              <button type="button" onClick={openMix.cancel}
                className="px-2 py-0.5 text-[10px] rounded border border-surface-border text-gray-400 hover:text-gray-200 hover:bg-surface-hover transition-colors">
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              disabled={mixQueue.length === 0}
              onClick={openMix.open}
              title="Open the whole loaded set as an editable timeline in Mix"
              className="flex items-center gap-1 px-2 py-0.5 text-[10px] rounded border border-accent/50 text-accent hover:bg-accent/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            >
              <svg className="w-2.5 h-2.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1 3h10M1 6h10M1 9h6" /></svg>
              Open in Mix
            </button>
          )
        )}
        <button
          type="button"
          disabled={mixQueue.length === 0}
          onClick={() => openReadyCheck()}
          title="Check every queued track is on this Mac before you start"
          className="flex items-center gap-1 px-2 py-0.5 text-[10px] rounded border border-surface-border text-gray-400 hover:text-gray-200 hover:bg-surface-hover transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          <svg className="w-2.5 h-2.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6.5l2.5 2.5L10 3" /></svg>
          Check files
        </button>
        <ReadyCheckDialog open={readyCheck !== null} onClose={() => setReadyCheck(null)} subject="this session's queue" items={readyCheck ?? []} />
        {!isPro ? (
          <button type="button" onClick={() => onUpsell()} title="Loading templates & sessions is a Pro feature"
            className="flex items-center gap-1 bg-surface-panel border border-surface-border rounded px-2 py-0.5 text-[10px] text-gray-500 hover:text-accent hover:border-accent/50 transition-colors">
            Load…
            <LockIcon />
          </button>
        ) : (savedMixes.length > 0 || mixSessions.length > 0 || systemPresets.length > 0) ? (
          <span data-tour="session-load" className="flex items-center gap-1">
            <select value={loadSel} onChange={(e) => handleLoadSelection(e.target.value)}
              className="bg-surface-panel border border-surface-border rounded px-2 py-0.5 text-[10px] text-gray-300 outline-none max-w-[160px]"
              title="Load a system preset, template, or recorded session">
              <option value="">Load…</option>
              {systemPresets.length > 0 && (
                <optgroup label="System Presets">
                  {systemPresets.map((m) => <option key={m.id} value={`sys:${m.id}`}>{m.name} (system preset)</option>)}
                </optgroup>
              )}
              {savedMixes.length > 0 && (
                <optgroup label="Templates">
                  {savedMixes.map((m) => <option key={m.id} value={`tpl:${m.id}`}>{m.name}</option>)}
                </optgroup>
              )}
              {mixSessions.length > 0 && (
                <optgroup label="Recorded Sessions">
                  {mixSessions.map((s) => <option key={s.id} value={`ses:${s.id}`}>{s.name}</option>)}
                </optgroup>
              )}
            </select>
            {loadSel && (!loadSel.startsWith('sys:') || isAdmin) && (
              <button type="button" onClick={deleteLoadSelection}
                title={loadSel.startsWith('ses:') ? 'Delete this recorded session' : loadSel.startsWith('sys:') ? 'Delete this system preset (admin)' : 'Delete this template'}
                className="text-gray-500 transition-colors hover:text-gray-400">
                <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2 3h8M4.5 3V2h3v1M4 3v6M6 3v6M8 3v6M3 3l.5 7h5l.5-7" /></svg>
              </button>
            )}
          </span>
        ) : null}
        {isPro && <SessionMenu hasCurrent={hasCurrent} isAdmin={isAdmin} />}
      </div>
    </div>
  )
}

/** Time recorded so far. Its own component so only this text updates each second. */
function RecordingTime(): JSX.Element {
  const startedAt = useLibraryStore((s) => s.recording?.startedAt)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <span className="text-[10px] text-gray-500 tabular-nums shrink-0">
      {formatClock(startedAt === undefined ? 0 : (now - startedAt) / 1000)}
    </span>
  )
}

/** Name of whatever was loaded. Recorded sessions can be renamed here. */
function SessionName({ loadSel }: { loadSel: string }): JSX.Element {
  const savedMixes = useLibraryStore((s) => s.savedMixes)
  const mixSessions = useLibraryStore((s) => s.mixSessions)
  const systemPresets = useLibraryStore((s) => s.systemPresets)
  const renameMixSession = useLibraryStore((s) => s.renameMixSession)
  const [renamingSession, setRenamingSession] = useState(false)
  const [renameValue, setRenameValue] = useState('')

  const loadedSes = loadSel.startsWith('ses:') ? mixSessions.find((s) => s.id === loadSel.slice(4)) ?? null : null
  const loadedTpl = loadSel.startsWith('tpl:') ? savedMixes.find((m) => m.id === loadSel.slice(4)) ?? null : null
  const loadedSys = loadSel.startsWith('sys:') ? systemPresets.find((m) => m.id === loadSel.slice(4)) ?? null : null
  const displayName = loadedSes?.name ?? loadedTpl?.name ?? loadedSys?.name ?? null
  const canRename = loadedSes !== null

  if (renamingSession && canRename) {
    return (
      <input
        autoFocus
        value={renameValue}
        onChange={(e) => setRenameValue(e.target.value)}
        onBlur={() => { const t = renameValue.trim(); if (t && loadedSes) renameMixSession(loadedSes.id, t); setRenamingSession(false) }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { const t = renameValue.trim(); if (t && loadedSes) renameMixSession(loadedSes.id, t); setRenamingSession(false) }
          if (e.key === 'Escape') setRenamingSession(false)
        }}
        className="w-44 h-6 px-1.5 text-xs text-gray-200 border rounded outline-none bg-surface-base border-accent shrink-0"
        placeholder="Session name"
      />
    )
  }

  return (
    <span className="flex items-center gap-1.5 shrink-0">
      <span
        className={`text-xs truncate cursor-default select-none ${displayName ? 'text-gray-400' : 'text-gray-500'}`}
        onDoubleClick={() => { if (canRename && displayName) { setRenameValue(displayName); setRenamingSession(true) } }}
        title={canRename ? 'Double-click to rename' : undefined}
      >
        <span className="text-gray-500">Session:</span>{' '}
        {displayName ?? 'Untitled'}
      </span>
      {canRename && (
        <button
          type="button"
          onClick={() => { if (displayName) { setRenameValue(displayName); setRenamingSession(true) } }}
          className="text-gray-500 transition-colors hover:text-gray-300"
          title="Rename session"
        >
          <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8.5 1.5l2 2L3 11H1V9L8.5 1.5z" />
          </svg>
        </button>
      )}
    </span>
  )
}
