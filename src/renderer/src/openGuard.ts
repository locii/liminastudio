import { useUIStore } from './uiStore'
import { useSessionStore } from './mix/store/sessionStore'
import { useLibraryStore } from './library/store/libraryStore'
import { hasUnsavedWork } from './mix/lib/sessionFile'
import { saveBeforeLeaving } from './mix/lib/saveSession'

// The pending "open" action, run once the overwrite is confirmed (Replace, or
// Save-then-open).
let pendingOpen: (() => void) | null = null

/**
 * Run an "Open in Mix/Session" action, but if the target already has content
 * (Mix has clips / Session has queue items), first prompt Save / Replace / Cancel.
 */
export function requestOpen(target: 'mix' | 'session', open: () => void): void {
  const hasContent = target === 'mix'
    ? useSessionStore.getState().clips.length > 0
    : useLibraryStore.getState().mixQueue.length > 0
  if (hasContent) {
    pendingOpen = open
    useUIStore.getState().setOverwritePrompt(target)
  } else {
    open()
  }
}

/**
 * Run something that replaces the open mix from within Mix itself (New, Open,
 * Import, a .limina opened from Finder). Asks first only if work would be lost.
 */
export function requestReplaceMix(open: () => void): void {
  if (hasUnsavedWork(useSessionStore.getState())) {
    pendingOpen = open
    useUIStore.getState().setOverwritePrompt('mix')
  } else {
    open()
  }
}

/** Replace: proceed with the pending open, knowingly discarding current content. */
export function replaceAndOpen(): void {
  if (useUIStore.getState().overwritePrompt === 'mix') {
    const { currentFilePath } = useSessionStore.getState()
    window.electronAPI.clearAutosave(currentFilePath ?? undefined).catch(console.error)
  }
  runPending()
}

/** Save the current mix/session, then proceed with the pending open. If the save
 *  is cancelled or fails, nothing is replaced and the prompt stays up. */
export async function saveThenOpen(): Promise<void> {
  const target = useUIStore.getState().overwritePrompt
  const requested = pendingOpen
  if (target === 'mix') {
    if (!(await saveBeforeLeaving())) return
    if (pendingOpen !== requested) return // cancelled while saving
  } else if (target === 'session') {
    useLibraryStore.getState().saveMix(`Session — ${new Date().toLocaleString()}`)
  }
  runPending()
}

function runPending(): void {
  const open = pendingOpen
  pendingOpen = null
  useUIStore.getState().setOverwritePrompt(null)
  open?.()
}

export function cancelOpen(): void {
  pendingOpen = null
  useUIStore.getState().setOverwritePrompt(null)
}
