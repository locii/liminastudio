import { useSessionStore } from './mix/store/sessionStore'
import { loadWaveform } from './mix/lib/waveforms'
import { useUIStore } from './uiStore'
import { stopAllPlayback } from './navigate'
import { parseSession, type SessionData } from './mix/lib/sessionFile'

/**
 * Load a Mix session (a `.limina` snapshot object — tracks + clips, as produced
 * by buildLiminaSession / materialise) into the Mix workspace in-app, fetch its
 * waveforms, and switch to the Mix surface. Used by "Open in Mix" everywhere.
 * Pass `from.filePath` only when the session was read from that file.
 */
export function openInMix(
  session: SessionData | string,
  from?: { filePath?: string | null; dirty?: boolean },
): void {
  try {
    const data = typeof session === 'string' ? parseSession(session) : session
    stopAllPlayback() // moving into Mix — stop any session/timeline playback first
    const store = useSessionStore.getState()
    store.loadSnapshot(data, from)

    // Fetch waveforms for each unique clip (Mix's interleaved peaks).
    const seen = new Set<string>()
    for (const clip of data.clips) {
      if (!clip.filePath || seen.has(clip.filePath)) continue
      seen.add(clip.filePath)
      void loadWaveform(clip.filePath, clip.duration)
    }

    useUIStore.getState().setSurface('mix')
  } catch (e) {
    console.error('[openInMix] failed', e)
  }
}
