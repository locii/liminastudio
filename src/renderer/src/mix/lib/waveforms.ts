import { useSessionStore } from '../store/sessionStore'
import { peakCount } from './peakCount'

/** Load a file's waveform into the session. */
export async function loadWaveform(filePath: string, duration: number): Promise<void> {
  const { waveforms, setWaveform } = useSessionStore.getState()
  if (!waveforms[filePath]?.peaks.length) setWaveform(filePath, { peaks: [], loading: true })
  try {
    const peaks = await window.electronAPI.getWaveformPeaks(filePath, peakCount(duration || 300))
    setWaveform(filePath, { peaks, loading: false, missing: false })
  } catch (e) {
    console.error('[waveform] could not read', filePath, e)
    setWaveform(filePath, { peaks: [], loading: false })
  }
}

/**
 * Load a waveform again after a problem. A file with no sound in it (usually a
 * cloud file that hasn't downloaded) is flagged missing, so the clip shows the
 * red placeholder with its Locate button instead of looking blank.
 */
export async function rebuildWaveform(filePath: string, duration: number): Promise<'ok' | 'empty' | 'failed'> {
  const { setWaveform } = useSessionStore.getState()
  setWaveform(filePath, { peaks: [], loading: true })
  try {
    const peaks = await window.electronAPI.getWaveformPeaks(filePath, peakCount(duration || 300))
    const ok = peaks.some((v) => v !== 0)
    if (!ok) console.warn('[waveform] no audio in', filePath)
    // Say `missing` either way: setWaveform merges, so an old flag would stick.
    setWaveform(filePath, { peaks: ok ? peaks : [], loading: false, missing: !ok })
    return ok ? 'ok' : 'empty'
  } catch (e) {
    console.error('[waveform] rebuild failed for', filePath, e)
    setWaveform(filePath, { peaks: [], loading: false, missing: true })
    return 'failed'
  }
}
