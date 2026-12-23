import { useCallback, useEffect, useState } from 'react'
import { audioEngine } from '../audio/audioEngine'
import { importSession } from '../lib/importSession'
import { loadClips } from '../lib/loadClips'
import { findSaveProblems, writeSession } from '../lib/saveSession'
import { parseSession, serializeSession } from '../lib/sessionFile'
import { useSessionStore } from '../store/sessionStore'
import { useToastStore } from '../store/toastStore'
import { requestReplaceMix } from '../../openGuard'

const toast = useToastStore.getState().add

/** Everything the File menu does: open, save, back up, collect and import. */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useSessionFiles() {
  /** Progress of reading files ahead of playback. */
  const [warmup, setWarmup] = useState<{ done: number; total: number } | null>(null)
  /** What is wrong with the mix, while asking whether to save over a good one. */
  const [saveProblems, setSaveProblems] = useState<string | null>(null)

  const saveAndReport = useCallback(async (asNew: boolean) => {
    try {
      if (await writeSession({ asNew })) toast(asNew ? 'Project saved' : 'Session saved', 'success')
    } catch (e) {
      toast(`Save failed: ${e}`, 'error')
    }
  }, [])

  // Save the current session as a NEW project folder (migrates a loose .limina).
  const saveAsProject = useCallback(() => saveAndReport(true), [saveAndReport])

  // Save-guard: never let a degraded read (zero-length clips / missing audio)
  // silently overwrite a good mix. Warn first; the actual save is atomic + keeps
  // a rolling backup, so an accepted overwrite is still recoverable.
  const saveSession = useCallback(async () => {
    const problems = await findSaveProblems()
    if (problems) { setSaveProblems(problems); return }
    await saveAndReport(false)
  }, [saveAndReport])

  // Auto-dismiss the warmup bar 2 seconds after it completes
  useEffect(() => {
    if (warmup && warmup.done >= warmup.total && warmup.total > 0) {
      const t = setTimeout(() => setWarmup(null), 2000)
      return () => clearTimeout(t)
    }
    return undefined
  }, [warmup])

  const triggerWarmup = useCallback(() => {
    const paths = [...new Set(useSessionStore.getState().clips.map((c) => c.filePath))]
    if (paths.length === 0) return
    setWarmup({ done: 0, total: paths.length })
    audioEngine.warmup(paths, (done, total) => {
      setWarmup({ done, total })
    })
  }, [])

  const applySession = useCallback(async (result: { json: string; filePath: string }, { dirty = false }: { dirty?: boolean } = {}) => {
    const data = parseSession(result.json)
    audioEngine.cancelWarmup()
    setWarmup(null)
    useSessionStore.getState().loadSnapshot(data, { filePath: result.filePath, dirty })
    await loadClips(data.clips)
    toast('Session loaded', 'success')
    triggerWarmup()
  }, [triggerWarmup])

  const revertToBackup = useCallback(async () => {
    const { currentFilePath } = useSessionStore.getState()
    if (!currentFilePath) { toast('Save the session once before reverting to a backup', 'info'); return }
    const result = await window.electronAPI.revertToBackup(currentFilePath)
    if (!result) return
    try {
      // The backup differs from the file on disk until it's saved back.
      await applySession(result, { dirty: true })
    } catch (e) {
      toast(`Failed to load backup: ${e}`, 'error')
    }
  }, [applySession])

  const pickSession = useCallback(async () => {
    const result = await window.electronAPI.loadSession()
    if (!result) return
    try {
      await applySession(result)
    } catch (e) {
      toast(`Failed to load session: ${e}`, 'error')
    }
  }, [applySession])

  const openSession = useCallback(() => requestReplaceMix(() => { void pickSession() }), [pickSession])

  // Loads straight away: callers have already asked about unsaved work.
  const loadRecentSession = useCallback(async (filePath: string) => {
    const result = await window.electronAPI.openRecentSession(filePath)
    if (!result) { toast('File not found', 'error'); return }
    try {
      await applySession(result)
    } catch (e) {
      toast(`Failed to load session: ${e}`, 'error')
    }
  }, [applySession])

  const openRecentSession = useCallback(
    (filePath: string) => requestReplaceMix(() => { void loadRecentSession(filePath) }),
    [loadRecentSession],
  )

  const runImport = useCallback(async (...args: Parameters<typeof importSession>): Promise<void> => {
    await importSession(...args)
    triggerWarmup()
  }, [triggerWarmup])

  const handleNewSession = useCallback(() => requestReplaceMix(() => {
    audioEngine.cancelWarmup()
    setWarmup(null)
    useSessionStore.getState().newSession()
  }), [])

  // Collect and ZIP write the whole session to its file with clips pointing at
  // the copied audio. Bring those paths back into the open mix; returns how many
  // files moved. Edits made while the copy ran are kept and stay unsaved.
  const applyCollected = useCallback((updatedJson: string, sentJson: string): number => {
    const { clips, relinkClips } = useSessionStore.getState()
    const unchanged = serializeSession(useSessionStore.getState()) === sentJson
    const pathById = new Map(parseSession(updatedJson).clips.map((c) => [c.id, c.filePath]))
    const moved = new Set(clips.filter((c) => pathById.has(c.id) && pathById.get(c.id) !== c.filePath).map((c) => pathById.get(c.id)))
    relinkClips(pathById)
    if (unchanged) {
      useSessionStore.getState().markClean()
      window.electronAPI.clearAutosave(useSessionStore.getState().currentFilePath ?? undefined).catch(console.error)
    }
    return moved.size
  }, [])

  const handleCollect = useCallback(async () => {
    const filePath = useSessionStore.getState().currentFilePath
    if (!filePath) { toast('Save the session first before collecting files', 'error'); return }
    try {
      const json = serializeSession(useSessionStore.getState())
      const n = applyCollected(await window.electronAPI.collectProject(json, filePath), json)
      toast(n > 0 ? `${n} file${n === 1 ? '' : 's'} moved to files/ folder` : 'All files already collected', 'success')
    } catch (e) { toast(`Collect failed: ${e}`, 'error') }
  }, [applyCollected])

  const handleExportZip = useCallback(async () => {
    const filePath = useSessionStore.getState().currentFilePath
    if (!filePath) { toast('Save the session first before exporting', 'error'); return }
    try {
      const json = serializeSession(useSessionStore.getState())
      const result = await window.electronAPI.exportProjectZip(json, filePath)
      if (!result) return
      applyCollected(result.updatedJson, json)
      toast(`Exported to ${result.zipPath.split('/').pop()}`, 'success')
    } catch (e) { toast(`Export failed: ${e}`, 'error') }
  }, [applyCollected])

  return {
    warmup,
    saveProblems,
    cancelSave: () => setSaveProblems(null),
    saveAnyway: () => { setSaveProblems(null); void saveAndReport(false) },
    saveSession, saveAsProject, revertToBackup, openSession, loadRecentSession, openRecentSession,
    handleNewSession, handleCollect, handleExportZip, runImport,
  }
}
