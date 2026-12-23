import { useSessionStore } from '../store/sessionStore'
import { serializeSession } from './sessionFile'

/** Describe anything that makes the current mix a degraded copy (zero-length
 *  clips, missing audio), or null when it's safe to save over the file. */
export async function findSaveProblems(): Promise<string | null> {
  const { clips } = useSessionStore.getState()
  const badDuration = clips.filter((c) => !(c.duration > 0)).length
  const uniquePaths = [...new Set(clips.map((c) => c.filePath))]
  const missing = (await window.electronAPI.checkFilesExist(uniquePaths).catch(() => [] as string[])).length
  const parts: string[] = []
  if (badDuration > 0) parts.push(`${badDuration} clip${badDuration > 1 ? 's' : ''} with unknown length`)
  if (missing > 0) parts.push(`${missing} missing file${missing > 1 ? 's' : ''}`)
  return parts.length > 0 ? parts.join(' and ') : null
}

/**
 * Write the mix to its file, or to a new project folder if it has none (or
 * `asNew`). Returns false if the user cancelled the dialog; throws if the write
 * failed. The main process writes atomically and keeps a backup.
 */
export async function writeSession({ asNew = false }: { asNew?: boolean } = {}): Promise<boolean> {
  const state = useSessionStore.getState()
  const json = serializeSession(state)
  let filePath = asNew ? null : state.currentFilePath
  if (filePath) {
    await window.electronAPI.saveSessionAs(json, filePath)
  } else {
    filePath = await window.electronAPI.saveProject(json, state.sessionLabel || undefined)
    if (!filePath) return false
    useSessionStore.getState().setCurrentFile(filePath)
  }
  // Anything changed while the dialog or write was in progress is still unsaved.
  if (serializeSession(useSessionStore.getState()) === json) {
    useSessionStore.getState().markClean()
    window.electronAPI.clearAutosave(filePath).catch(console.error)
  }
  return true
}

/**
 * Save from outside the Mix screen (quitting, or before opening another mix),
 * asking through native prompts. Resolves true only if the mix is on disk.
 */
export async function saveBeforeLeaving(): Promise<boolean> {
  try {
    const problems = await findSaveProblems()
    if (problems) {
      const ok = await window.electronAPI.confirm({
        message: 'Save this mix as it is?',
        detail: `It has ${problems}. A backup of the existing file is kept either way.`,
        confirmLabel: 'Save anyway',
      })
      if (!ok) return false
    }
    return await writeSession()
  } catch (e) {
    console.error('[saveBeforeLeaving] failed', e)
    await window.electronAPI.confirm({
      message: "Your mix couldn't be saved",
      detail: `${e instanceof Error ? e.message : e}\n\nNothing has been closed or replaced.`,
      confirmLabel: 'OK',
    }).catch(() => false)
    return false
  }
}
