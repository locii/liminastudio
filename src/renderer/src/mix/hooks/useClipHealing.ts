import { useEffect, useRef } from 'react'
import { audioEngine } from '../audio/audioEngine'
import { peakCount } from '../lib/peakCount'
import { loadWaveform } from '../lib/waveforms'
import { useSessionStore } from '../store/sessionStore'
import { useToastStore } from '../store/toastStore'
import { formatDuration } from '../../ui/format'

const toast = useToastStore.getState().add

/** Repairs clips whose file was missing, or not downloaded yet, once it can be read. */
export function useClipHealing(): void {
  // Self-heal stale "File missing" placeholders. A clip whose source was an
  // online-only cloud file (or briefly unreadable) decodes to silence and gets
  // flagged missing; that flag then sticks in the in-memory waveform store even
  // after the file is fully local. On every window focus, re-check any
  // missing-flagged clip against disk and rebuild its waveform if it's now
  // readable — mirroring the Library's auto-rescan-on-focus.
  useEffect(() => {
    let running = false
    const revalidate = async (): Promise<void> => {
      if (running) return
      const { clips, waveforms } = useSessionStore.getState()
      const flagged = [
        ...new Set(clips.map((c) => c.filePath).filter((fp) => waveforms[fp]?.missing === true)),
      ]
      if (flagged.length === 0) return
      running = true
      try {
        // checkFilesExist returns the subset that is ABSENT; anything not in it
        // is present on disk and worth a fresh peak read.
        const absent = new Set(
          await window.electronAPI.checkFilesExist(flagged).catch(() => flagged),
        )
        const present = flagged.filter((fp) => !absent.has(fp))
        await Promise.all(
          present.map(async (fp) => {
            const dur = useSessionStore.getState().clips.find((c) => c.filePath === fp)?.duration ?? 300
            try {
              const peaks = await window.electronAPI.getWaveformPeaks(fp, peakCount(dur))
              // Only clear the flag once real audio decodes; a still-empty read
              // (cloud file not yet downloaded) stays flagged for the next focus.
              if (peaks.some((v) => v !== 0)) useSessionStore.getState().setWaveform(fp, { peaks, loading: false, missing: false })
            } catch { /* leave flagged; next focus retries */ }
          }),
        )
        // Recompute the engine's skip-list so healed clips play again.
        const wf = useSessionStore.getState().waveforms
        const stillMissing = [
          ...new Set(
            useSessionStore.getState().clips.map((c) => c.filePath).filter((p) => wf[p]?.missing === true),
          ),
        ]
        audioEngine.setMissingPaths(stillMissing)
      } finally {
        running = false
      }
    }
    const onFocus = (): void => void revalidate()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  // Self-healing: any clip whose duration was saved as 0 (file missing/dataless
  // at build time) collapses to a zero-width sliver and throws off the layout.
  // Whenever such a clip appears — from ANY load path (open, autosave, Open-in-Mix,
  // import, drag) — restore its true length via ffmpeg and ripple the later clips
  // back so nothing overlaps. Runs once per clip id (guarded) and is reviewable:
  // it flags each healed clip and only persists when the user saves.
  const healedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    const runHeal = (): void => {
      const { clips } = useSessionStore.getState()
      for (const c of clips) {
        if (c.duration > 0 || healedRef.current.has(c.id)) continue
        healedRef.current.add(c.id)
        const clipId = c.id, filePath = c.filePath, fileName = c.fileName, trackId = c.trackId
        void (async (): Promise<void> => {
          try {
            const missing = await window.electronAPI.checkFilesExist([filePath])
            if (missing.length > 0) {
              // Can't recover length without the file — flag it and allow a
              // re-heal later once the user relinks it via "Locate file…".
              useSessionStore.getState().setWaveform(filePath, { trackId, peaks: [], loading: false, missing: true })
              healedRef.current.delete(clipId)
              return
            }
            const dur = await window.electronAPI.getFileDuration(filePath)
            if (!(dur > 0)) { healedRef.current.delete(clipId); return }
            useSessionStore.getState().healClipDuration(clipId, dur)
            toast(`Restored “${fileName}” to full length (${formatDuration(dur)}) — check its trim`, 'info', 6000)
            await loadWaveform(filePath, dur)
            // Clear the guard: the clip is now duration>0 so it won't re-trigger
            // this session, but reloading the same file from disk (unhealed) will.
            healedRef.current.delete(clipId)
          } catch {
            healedRef.current.delete(clipId)
          }
        })()
      }
    }
    runHeal()
    return useSessionStore.subscribe(runHeal)
  }, [])
}
