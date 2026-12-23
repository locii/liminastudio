import { useCallback, useEffect, useRef, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import { tracklistText } from '../../lib/sessionQueue'
import { viewInSessions } from '../../lib/viewInSessions'

/** The "…" menu: copy the tracklist, open recordings, save as a template or preset. */
export function SessionMenu({ hasCurrent, isAdmin }: { hasCurrent: boolean; isAdmin: boolean }): JSX.Element {
  const mixQueue = useLibraryStore((s) => s.mixQueue)
  const mixSessions = useLibraryStore((s) => s.mixSessions)
  const saveMix = useLibraryStore((s) => s.saveMix)
  const loadSystemPresets = useLibraryStore((s) => s.loadSystemPresets)

  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])

  const [copied, setCopied] = useState(false)
  const copyTracklist = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(tracklistText())
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard unavailable */ }
  }

  // Inline name entry: Electron blocks window.prompt.
  const [savingName, setSavingName] = useState<string | null>(null)
  const confirmSave = useCallback(() => {
    const name = (savingName ?? '').trim()
    if (name) saveMix(name)
    setSavingName(null)
  }, [savingName, saveMix])
  // Admins: publish the current queue as a system preset straight to MFB,
  // so it's live for every user with no app release. Only portable tag-generator
  // items are kept — local `track` items reference a machine-local file id.
  const [savingPresetName, setSavingPresetName] = useState<string | null>(null)
  const [presetSaving, setPresetSaving] = useState(false)
  const confirmSavePreset = useCallback(async () => {
    const name = (savingPresetName ?? '').trim()
    if (!name) { setSavingPresetName(null); return }
    const st = useLibraryStore.getState()
    const queue = st.mixQueue
      .filter((q) => q.kind === 'tags')
      .map((q, i) => ({ ...q, id: `sys_item_${i}`, upcoming: [] as string[] }))
    const payload = {
      queue, mixTags: st.mixTags, mixMatchMode: st.mixMatchMode,
      mixFeatureTargets: st.mixFeatureTargets, mixFadeMs: st.mixFadeMs, mixTailTags: st.mixTailTags,
    }
    setSavingPresetName(null)
    setPresetSaving(true)
    try {
      await window.electronAPI.saveSystemPreset({ name, payload })
      await loadSystemPresets()
    } catch (e) {
      console.error('[saveSystemPreset] failed', e)
    } finally {
      setPresetSaving(false)
    }
  }, [savingPresetName, loadSystemPresets])

  return (
    <div data-tour="session-export" className="relative" ref={menuRef}>
      <button type="button" onClick={() => setOpen((v) => !v)} title="Session options"
        className={`flex items-center justify-center w-6 h-6 rounded border transition-colors ${open ? 'border-accent/50 bg-accent/10 text-accent' : 'border-surface-border text-gray-400 hover:text-gray-200 hover:bg-surface-hover'}`}>
        <svg className="w-3.5 h-3.5" viewBox="0 0 14 14" fill="currentColor"><circle cx="3" cy="7" r="1.1" /><circle cx="7" cy="7" r="1.1" /><circle cx="11" cy="7" r="1.1" /></svg>
      </button>
      {open && (
        <div onClick={() => setOpen(false)}
          className="absolute right-0 top-7 z-50 min-w-[180px] rounded border border-surface-border bg-surface-panel shadow-lg py-1 text-[11px]">
          <button type="button" onClick={() => copyTracklist()} disabled={!hasCurrent && mixQueue.length === 0}
            className="w-full text-left px-3 py-1.5 text-gray-300 hover:bg-surface-hover hover:text-gray-100 disabled:opacity-40 transition-colors">
            {copied ? 'Copied ✓' : 'Export tracklist'}
          </button>
          <button type="button" onClick={() => viewInSessions(mixSessions[0]?.id ?? '')} disabled={mixSessions.length === 0}
            className="w-full text-left px-3 py-1.5 text-gray-300 hover:bg-surface-hover hover:text-gray-100 disabled:opacity-40 transition-colors">
            Recorded sessions{mixSessions.length > 0 ? ` · ${mixSessions.length}` : ''} →
          </button>
          <div className="my-1 border-t border-surface-border" />
          <span data-tour="session-save-template">
            {savingName !== null ? (
              <div className="flex items-center gap-1 px-3 py-1.5" onClick={(e) => e.stopPropagation()}>
                <input autoFocus value={savingName} onChange={(e) => setSavingName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') confirmSave(); else if (e.key === 'Escape') setSavingName(null) }}
                  onBlur={() => setSavingName(null)} placeholder="Template name…"
                  className="w-32 bg-surface-panel border border-surface-border rounded px-1.5 py-0.5 text-[10px] text-gray-200 placeholder-gray-700 outline-none focus:border-accent/50" />
                <button type="button" onMouseDown={(e) => { e.preventDefault(); confirmSave() }} className="text-[10px] text-accent hover:text-accent/80 transition-colors">Save</button>
              </div>
            ) : (
              <button type="button" onClick={(e) => { e.stopPropagation(); setSavingName('') }}
                className="w-full text-left px-3 py-1.5 text-gray-300 hover:bg-surface-hover hover:text-gray-100 transition-colors">
                Save as Template
              </button>
            )}
          </span>
          {isAdmin && (
            savingPresetName !== null ? (
              <div className="flex items-center gap-1 px-3 py-1.5" onClick={(e) => e.stopPropagation()}>
                <input autoFocus value={savingPresetName} onChange={(e) => setSavingPresetName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void confirmSavePreset(); else if (e.key === 'Escape') setSavingPresetName(null) }}
                  onBlur={() => setSavingPresetName(null)} placeholder="System preset name…"
                  className="w-36 bg-surface-panel border border-surface-border rounded px-1.5 py-0.5 text-[10px] text-gray-200 placeholder-gray-700 outline-none focus:border-accent/50" />
                <button type="button" onMouseDown={(e) => { e.preventDefault(); void confirmSavePreset() }} className="text-[10px] text-accent hover:text-accent/80 transition-colors">Publish</button>
              </div>
            ) : (
              <button type="button" onClick={(e) => { e.stopPropagation(); setSavingPresetName('') }}
                disabled={presetSaving || mixQueue.filter((q) => q.kind === 'tags').length === 0}
                className="w-full text-left px-3 py-1.5 text-gray-300 hover:bg-surface-hover hover:text-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title={mixQueue.filter((q) => q.kind === 'tags').length === 0
                  ? 'Add a tag generator to the queue first — presets only store tag generators (not individual tracks)'
                  : "Publish this queue's tag generators as a system preset for all users (admin)"}>
                {presetSaving ? 'Publishing…' : 'Save as System Preset'}
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}
