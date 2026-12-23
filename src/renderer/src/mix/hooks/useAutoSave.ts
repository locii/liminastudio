import { useEffect } from 'react'
import { useSessionStore } from '../store/sessionStore'
import { hasUnsavedWork, serializeAutosave } from '../lib/sessionFile'

const INTERVAL_MS = 60_000

// Saves the mix to a crash-recovery file every 60 s while it has unsaved work.
// Runs at the umbrella level, so it keeps going on every workspace. The file is
// cleared when the mix is saved or knowingly discarded, so one found at launch
// means work was lost.
export function useAutoSave(): void {
  useEffect(() => {
    const id = setInterval(() => {
      const state = useSessionStore.getState()
      if (!hasUnsavedWork(state)) return
      window.electronAPI
        .autosaveSession(serializeAutosave(state), state.currentFilePath ?? undefined)
        .catch(console.error)
    }, INTERVAL_MS)
    return () => clearInterval(id)
  }, [])
}
