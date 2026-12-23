import { useUIStore } from '../../uiStore'

/** Open the Sessions view with a recorded session selected. */
export function viewInSessions(sessionId: string): void {
  const ui = useUIStore.getState()
  ui.setCollectionsPendingSessionId(sessionId)
  ui.setCollectionsView('sessions')
  ui.setSurface('playlists')
}
