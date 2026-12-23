import { useEffect, useRef, useState } from 'react'
import { useLibraryStore } from '../store/libraryStore'
import { getGenStart } from '../lib/mixSelection'
import type { LibraryFile } from '../types'
import { formatClock } from '../../ui/format'

// The parts of Session Mode that move with playback. They're separate so the
// ~15 updates a second (60 during a crossfade) redraw only these, not the whole
// panel with its queue and track pool.

/** Top-right status: the crossfade in progress, or time left on a timed tag group. */
export function NowPlayingStatus({ cur }: { cur: LibraryFile | null }): JSX.Element | null {
  const state = useLibraryStore((s) => s.mixPlayback)
  const front = useLibraryStore((s) => s.mixQueue[0])

  if (state.fading && state.outgoing) {
    const remaining = Math.max(0, (state.fadeDurationMs - state.fadeElapsedMs) / 1000)
    return (
      <span className="flex items-center gap-1.5 text-[10px] text-accent">
        <svg className="w-3.5 h-3.5 animate-pulse" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M1 5h9l-2-2M15 11H6l2 2" />
        </svg>
        <span className="truncate max-w-[130px] text-gray-400">{state.outgoing.trackTitle || state.outgoing.fileName}</span>
        <span className="text-gray-500">→</span>
        <span className="truncate max-w-[130px] text-gray-300">{cur ? (cur.trackTitle || cur.fileName) : ''}</span>
        <span className="tabular-nums">· {remaining.toFixed(1)}s</span>
      </span>
    )
  }

  // Only the tag group that is generating right now counts down.
  const group = getGenStart()
  if (front?.kind !== 'tags' || front.durationMin == null || group?.id !== front.id) return null
  const left = (front.durationMin * 60000 - (Date.now() - group.at)) / 1000
  if (left <= 0) return null
  return (
    <span className="flex items-center gap-1 text-[10px] text-gray-500" title="Time left on this tag group before the next queue item takes over">
      <svg className="w-3 h-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="8" r="6.5" /><path d="M8 4.5V8l2.5 1.5" /></svg>
      <span className="text-gray-400 tabular-nums">{formatClock(left)}</span>
      <span>until next tag</span>
    </span>
  )
}

/** Waveform with playhead and cue markers, crossfade bar, and times. */
export function NowPlayingProgress({ cur, onSeek }: { cur: LibraryFile; onSeek: (seconds: number) => void }): JSX.Element {
  const state = useLibraryStore((s) => s.mixPlayback)
  const fadeInMs = useLibraryStore((s) => s.mixFadeIns[cur.id])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [canvasWidth, setCanvasWidth] = useState(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ro = new ResizeObserver(() => setCanvasWidth(canvas.offsetWidth))
    ro.observe(canvas); setCanvasWidth(canvas.offsetWidth)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    const w = canvas.offsetWidth, h = canvas.offsetHeight
    if (w === 0 || h === 0) return
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
    const ctx = canvas.getContext('2d'); if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h)
    const peaks = cur.peaks, mid = h / 2
    if (peaks.length === 0) { ctx.fillStyle = '#2a2a3a'; ctx.fillRect(0, mid - 0.5, w, 1); return }
    const dur = state.duration || cur.duration || 0
    const splitX = dur > 0 ? (state.currentTime / dur) * w : 0
    const barW = w / peaks.length
    for (let i = 0; i < peaks.length; i++) {
      const x = i * barW
      const barH = Math.max(1, peaks[i] * h * 0.92)
      const played = x < splitX
      ctx.fillStyle = played ? '#f2a65a' : '#4b4660'
      ctx.globalAlpha = played ? 1 : (state.fading ? 0.55 : 0.4)
      ctx.fillRect(x, mid - barH / 2, Math.max(0.5, barW - 0.5), barH)
    }
    ctx.globalAlpha = 1
    // Cue markers set on the track (intro-end teal, outro-start pink, fade-in orange).
    if (dur > 0) {
      const line = (ms: number | null | undefined, color: string): void => {
        if (ms == null) return
        ctx.fillStyle = color; ctx.globalAlpha = 0.6; ctx.fillRect(Math.round((ms / 1000 / dur) * w), 0, 1, h); ctx.globalAlpha = 1
      }
      line(cur.introEndMs, '#14b8a6')
      line(cur.outroStartMs, '#f472b6')
      if (fadeInMs) line(fadeInMs, '#f2a65a')
    }
    if (splitX > 0) { ctx.fillStyle = '#ffd9a8'; ctx.fillRect(Math.round(splitX) - 0.5, 0, 1, h) }
  }, [cur, state.currentTime, state.duration, state.fading, canvasWidth, fadeInMs])

  const fadeProgress = state.fadeDurationMs > 0 ? Math.min(1, state.fadeElapsedMs / state.fadeDurationMs) : 0

  return (
    <>
      <canvas
        ref={canvasRef}
        className="w-full h-24 mt-3 cursor-pointer"
        title="Click to cue and crossfade to this point"
        onClick={(e) => {
          if (!cur.duration) return
          const rect = e.currentTarget.getBoundingClientRect()
          const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
          onSeek(frac * cur.duration)
        }}
      />
      <div className="h-0.5 mt-1 bg-surface-border rounded overflow-hidden">
        {state.fading && <div className="h-full bg-accent transition-[width] duration-100" style={{ width: `${fadeProgress * 100}%` }} />}
      </div>
      <div className="flex items-center justify-between mt-1 font-mono text-[10px] tabular-nums text-gray-500">
        <span>{formatClock(state.currentTime)}</span>
        <span className="text-gray-500">−{formatClock(Math.max(0, state.duration - state.currentTime))} left</span>
        <span>{formatClock(state.duration)}</span>
      </div>
    </>
  )
}
