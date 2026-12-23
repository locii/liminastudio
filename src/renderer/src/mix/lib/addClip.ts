import { useSessionStore } from '../store/sessionStore'
import { useToastStore } from '../store/toastStore'
import { autoGainFor } from '../utils/autoGain'
import type { Clip } from '../types'
import { metadataFromLibrary } from './clipMetadata'
import { loadWaveform } from './waveforms'

/** File name without its folder or extension, as clips are labelled. */
export function clipName(path: string): string {
  return (path.split(/[\\/]/).pop() ?? path).replace(/\.[^.]+$/, '')
}

/**
 * Fill in a clip that was just added: waveform, matched loudness and track
 * details. Every way of adding a clip must call this. It runs in the background
 * and belongs to the add itself, so one undo removes the clip.
 */
export function finishAddingClip(clip: Clip): void {
  const { completeClip } = useSessionStore.getState()
  void loadWaveform(clip.filePath, clip.duration)
  void autoGainFor(clip.filePath).then((volume) => { if (volume != null) completeClip(clip.id, { volume }) })
  void metadataFromLibrary(clip.filePath).then((meta) => { if (meta) completeClip(clip.id, meta) })
}

interface NewClip {
  filePath: string
  trackId: string
  /** Seconds. Left out, the clip goes after the last one on the track. */
  startTime?: number
  /** Read from the file if left out. */
  duration?: number
}

/** Add an audio file to a track. Returns null, with a message, if it can't be read. */
export async function addFileToTrack({ filePath, trackId, startTime, duration }: NewClip): Promise<Clip | null> {
  const length = duration ?? (await window.electronAPI.getAudioMetadata(filePath))?.duration
  if (length === undefined) {
    useToastStore.getState().add(`Could not read: ${filePath.split(/[\\/]/).pop()}`, 'error')
    return null
  }
  const clip = useSessionStore.getState().addClipToTrack({
    trackId, name: clipName(filePath), filePath, duration: length, startTime,
  })
  finishAddingClip(clip)
  return clip
}
