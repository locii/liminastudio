import { useEffect } from 'react'
import { useSessionStore } from '../store/sessionStore'
import { hasUnsavedWork } from '../lib/sessionFile'
import { saveBeforeLeaving } from '../lib/saveSession'

/** Keeps the main process told whether closing would lose work, and saves the
 *  mix when the user picks Save in its quit prompt. */
export function useUnsavedGuard(): void {
  useEffect(() => {
    let sent = ''
    const sync = (): void => {
      const state = useSessionStore.getState()
      const unsaved = hasUnsavedWork(state)
      const key = `${unsaved}:${state.currentFilePath}`
      if (key === sent) return
      sent = key
      window.electronAPI.setUnsaved(unsaved, state.currentFilePath)
    }
    sync()
    return useSessionStore.subscribe(sync)
  }, [])

  useEffect(() => window.electronAPI.onSaveBeforeClose(saveBeforeLeaving), [])
}
