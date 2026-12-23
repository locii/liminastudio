import { audioEngine } from '../audio/audioEngine'
import { useSessionStore } from '../store/sessionStore'
import { useToastStore } from '../store/toastStore'
import type { Clip } from '../types'
import { metadataFromLibrary } from './clipMetadata'
import { loadWaveform } from './waveforms'

const toast = useToastStore.getState().add

/**
 * Load the waveforms and details of clips just opened. Missing files are flagged
 * first, so they show as placeholders and one absent file can't stall the rest.
 * A file gone from its place is looked for in the project's files/ folder.
 */
export async function loadClips(clips: Clip[]): Promise<void> {
  const uniquePaths = [...new Set(clips.map((c) => c.filePath))]
  const liminaPath = useSessionStore.getState().currentFilePath
  let missing: string[] = []
  // Project-folder fallback: for a file gone from its original location, look
  // for a collected copy in the project's files/ folder and relink to it.
  let resolvedMap: Record<string, string> = {}
  try {
    if (liminaPath) {
      const res = await window.electronAPI.resolveMissing(liminaPath, uniquePaths)
      resolvedMap = res.resolved
      missing = res.missing
      const moved = clips.filter((c) => resolvedMap[c.filePath])
      if (moved.length > 0) {
        useSessionStore.getState().relinkClips(new Map(moved.map((c) => [c.id, resolvedMap[c.filePath]])))
      }
    } else {
      missing = await window.electronAPI.checkFilesExist(uniquePaths)
    }
  } catch {
    missing = []
  }
  const missingSet = new Set(missing)
  audioEngine.setMissingPaths(missing)

  for (const clip of clips) {
    // Use the relinked path if this clip's original was recovered from files/.
    const fp = resolvedMap[clip.filePath] ?? clip.filePath
    if (missingSet.has(clip.filePath)) {
      useSessionStore.getState().setWaveform(clip.filePath, { trackId: clip.trackId, peaks: [], loading: false, missing: true })
      continue
    }
    // Clips saved with a bad duration (0/NaN) — metadata failed at import time
    // (float WAV, or a dataless Dropbox file). These are a zero-width sliver on
    // the timeline; the global heal effect restores their true length + ripples
    // the following clips. Just mark it loading here and let that effect run.
    if (!(clip.duration > 0)) {
      useSessionStore.getState().setWaveform(fp, { trackId: clip.trackId, peaks: [], loading: true, missing: false })
      continue
    }
    void loadWaveform(fp, clip.duration)
    if (clip.mfbTrackId == null) {
      void metadataFromLibrary(fp).then((meta) => { if (meta) useSessionStore.getState().annotateClip(clip.id, meta) })
    }
  }

  if (missing.length > 0) {
    toast(
      `${missing.length} file${missing.length === 1 ? '' : 's'} missing — shown as placeholders and skipped during playback`,
      'error',
      8000
    )
  }
}
