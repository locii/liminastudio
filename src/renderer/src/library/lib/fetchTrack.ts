import { useLibraryStore } from '../store/libraryStore'
import { matchPatch } from './mfbMatch'

/** Load a track's details from Music for Breathwork and link the file to it. False if it couldn't be loaded. */
export async function fetchAndApplyTrack(fileId: string, trackId: number): Promise<boolean> {
  const track = await window.electronAPI.mfbGetTrack(trackId)
  if (!track?.id || !track.title) return false
  // Read the file now: it may have changed while the track was loading.
  const { files, updateFile } = useLibraryStore.getState()
  const file = files.find((f) => f.id === fileId)
  if (!file) return false
  updateFile(fileId, matchPatch(file, track))
  return true
}
