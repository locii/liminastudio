import { useLibraryStore } from '../store/libraryStore'

export async function syncLibraryToMfb(): Promise<void> {
  const { files } = useLibraryStore.getState()

  // Guard: don't sync until the catalogue is loaded — an empty file list
  // would wipe all server-side library records.
  if (files.length === 0) return

  const trackIds = files
    .filter((f) => f.mfbApplied && f.mfbTrackId !== null)
    .map((f) => f.mfbTrackId as number)

  // Nothing matched (e.g. just after re-indexing everything): sending an empty
  // list would delete the server's records before they can be rebuilt.
  if (trackIds.length === 0) return

  try {
    await window.electronAPI.syncLibrary(trackIds)
    console.log(`[syncLibrary] synced ${trackIds.length} tracks`)
  } catch (err) {
    console.warn('[syncLibrary] failed:', err)
  }
}
