import { create } from 'zustand'
import { nanoid } from '../utils/nanoid'
import type { Track, Clip, WaveformData, Segment } from '../types'
import type { ClipMetadata } from '../lib/clipMetadata'
import { pickTrackColor } from '../types'
import type { SessionData } from '../lib/sessionFile'

// ── Crossfade computation ────────────────────────────────────────────────────

function computeCrossfades(clips: Clip[]): Clip[] {
  const byTrack = new Map<string, Clip[]>()
  for (const c of clips) {
    const list = byTrack.get(c.trackId)
    if (list) list.push(c)
    else byTrack.set(c.trackId, [c])
  }

  // Crossfade lengths by clip id; clips absent from these maps get 0.
  // Only crossfadeIn/Out are derived — user-set fadeIn/fadeOut are never touched.
  const xIn = new Map<string, number>()
  const xOut = new Map<string, number>()

  for (const trackClips of byTrack.values()) {
    const sorted = trackClips.length > 1 ? [...trackClips].sort((a, b) => a.startTime - b.startTime) : trackClips
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i]
      const b = sorted[i + 1]
      const aEff = a.duration - a.trimStart - a.trimEnd
      const bEff = b.duration - b.trimStart - b.trimEnd
      const overlap = a.startTime + aEff - b.startTime
      if (overlap > 0.05) {
        const fade = Math.max(0.1, Math.min(overlap, Math.min(aEff / 2, bEff / 2)))
        xOut.set(a.id, fade)
        xIn.set(b.id, fade)
      }
    }
  }

  // Return the same object for every clip whose crossfades are unchanged, so
  // components given a clip (ClipBlock, lanes) can skip re-rendering. Copying
  // every clip here meant each drag frame handed every clip a new object.
  return clips.map((c) => {
    const cin = xIn.get(c.id) ?? 0
    const cout = xOut.get(c.id) ?? 0
    return c.crossfadeIn === cin && c.crossfadeOut === cout ? c : { ...c, crossfadeIn: cin, crossfadeOut: cout }
  })
}

// ── History ──────────────────────────────────────────────────────────────────

type Snapshot = { tracks: Track[]; clips: Clip[] }
const MAX_HISTORY = 50

// ── Store ────────────────────────────────────────────────────────────────────

interface SessionState {
  tracks: Track[]
  clips: Clip[]
  segments: Segment[]
  segmentLaneHeight: number
  segmentLaneCollapsed: boolean
  trackHeights: Record<string, number>
  laneHeights: Record<string, number>
  waveforms: Record<string, WaveformData>
  selectedClipId: string | null
  selectedClipIds: string[]
  selectedTrackId: string | null
  copiedClip: Clip | null
  currentFilePath: string | null
  sessionLabel: string
  isDirty: boolean

  // History
  past: Snapshot[]
  future: Snapshot[]
  undo: () => void
  redo: () => void

  // Track / clip actions
  addTrackWithClip: (p: { name: string; filePath: string; duration: number }) => {
    track: Track
    clip: Clip
  }
  addClipToTrack: (p: { trackId: string; name: string; filePath: string; duration: number; startTime?: number }) => Clip
  addEmptyTrack: () => Track
  /** Add a clip to Track A or Track B (the first two tracks), creating them as needed.
   *  Places the clip on whichever of the two tracks ends soonest.
   *  `fadeIn` offsets the startTime back so the clip's fade-in overlaps with the other track's fade-out. */
  addToABTracks: (p: { name: string; filePath: string; duration: number; fadeIn?: number }) => { clip: Clip; newTrack: Track | null }
  removeTrack: (trackId: string) => void
  updateTrack: (trackId: string, patch: Partial<Track>) => void
  updateClip: (clipId: string, patch: Partial<Clip>) => void
  updateClipSilent: (clipId: string, patch: Partial<Clip>) => void
  /** Restore a clip whose duration was saved as 0 (file missing/dataless at build
   *  time) to its true full-file length, and ripple every later clip back by the
   *  reclaimed time so the healed clip doesn't overlap the following ones. */
  healClipDuration: (clipId: string, fullDuration: number) => void
  pushHistorySnapshot: (snap: { tracks: Track[]; clips: Clip[] }) => void
  removeClip: (clipId: string) => void
  removeClips: (clipIds: string[]) => void
  splitClip: (clipId: string, splitTime: number) => void
  duplicateClip: (clipId: string) => void
  copyClip: (clipId: string) => void
  pasteClip: (atTime: number, targetTrackId?: string) => void

  // Segments
  updateSegment: (id: string, patch: Partial<Pick<Segment, 'startTime' | 'endTime' | 'name' | 'color'>>) => void
  updateSegments: (updates: Array<{ id: string; patch: Partial<Pick<Segment, 'startTime' | 'endTime' | 'name' | 'color'>> }>) => void
  addSegment: (seg: Segment) => void
  removeSegment: (id: string) => void
  setSegmentLaneHeight: (h: number) => void
  setSegmentLaneCollapsed: (v: boolean) => void

  // Waveforms / selection / persistence
  setWaveform: (filePath: string, data: Partial<WaveformData>) => void
  selectClip: (clipId: string | null, addToSelection?: boolean) => void
  selectTrack: (trackId: string | null) => void
  setTrackHeight: (trackId: string, height: number) => void
  setLaneHeight: (trackId: string, height: number) => void
  /** Replace the mix. `filePath` is the file it came from; leave it out for a
   *  newly built mix, so saving can't overwrite the previously open one. */
  loadSnapshot: (snapshot: SessionData, from?: { filePath?: string | null; dirty?: boolean }) => void
  /** Point clips at new copies of the same audio (by clip id), keeping undo
   *  history and the waveforms already loaded. */
  relinkClips: (pathById: Map<string, string>) => void
  /** Fill in catalogue metadata found while loading. Not an edit: it adds no
   *  undo step and doesn't mark the mix unsaved. */
  annotateClip: (clipId: string, meta: ClipMetadata) => void
  /** Fill in a newly added clip (loudness, track details) once they're known.
   *  Part of adding it, so it goes into the undo history's copies of the clip
   *  instead of becoming a step of its own. */
  completeClip: (clipId: string, patch: ClipMetadata & { volume?: number }) => void
  newSession: () => void
  setCurrentFile: (filePath: string | null) => void
  setSessionLabel: (label: string) => void
  markClean: () => void
}

export const useSessionStore = create<SessionState>((set, get) => {
  // Push a snapshot BEFORE a state change (called synchronously in the action)
  function snapshot(): Snapshot {
    const { tracks, clips } = get()
    return { tracks, clips }
  }

  function historyPush(snap: Snapshot): Partial<SessionState> {
    return {
      past: [...get().past.slice(-(MAX_HISTORY - 1)), snap],
      future: [],
      isDirty: true,
    }
  }

  return {
    tracks: [],
    clips: [],
    segments: [],
    segmentLaneHeight: 36,
    segmentLaneCollapsed: false,
    trackHeights: {},
    laneHeights: {},
    waveforms: {},
    selectedClipId: null,
    selectedClipIds: [],
    selectedTrackId: null,
    copiedClip: null,
    currentFilePath: null,
    sessionLabel: '',
    isDirty: false,
    past: [],
    future: [],

    undo: () => {
      const { past, tracks, clips, future } = get()
      if (past.length === 0) return
      const prev = past[past.length - 1]
      set({
        ...prev,
        past: past.slice(0, -1),
        future: [{ tracks, clips }, ...future.slice(0, MAX_HISTORY - 1)],
        isDirty: true,
      })
    },

    redo: () => {
      const { future, tracks, clips, past } = get()
      if (future.length === 0) return
      const next = future[0]
      set({
        ...next,
        future: future.slice(1),
        past: [...past.slice(-(MAX_HISTORY - 1)), { tracks, clips }],
        isDirty: true,
      })
    },

    addTrackWithClip: ({ name, filePath, duration }) => {
      const snap = snapshot()
      const { tracks } = get()
      const track: Track = {
        id: nanoid(), name,
        color: pickTrackColor(tracks.length),
        volume: 1, muted: false, solo: false,
        order: tracks.length,
      }
      const clip: Clip = {
        id: nanoid(), trackId: track.id,
        filePath, fileName: name,
        startTime: 0, duration,
        trimStart: 0, trimEnd: 0,
        fadeIn: 0, fadeOut: 0, fadeInCurve: 0.5, fadeOutCurve: 0.5, crossfadeIn: 0, crossfadeOut: 0, volume: 1, automation: [],
      }
      set((s) => ({
        tracks: [...s.tracks, track],
        clips: [...s.clips, clip],
        waveforms: { ...s.waveforms, [filePath]: { trackId: track.id, peaks: [], loading: true } },
        ...historyPush(snap),
      }))
      return { track, clip }
    },

    addClipToTrack: ({ trackId, name, filePath, duration, startTime: explicitStart }) => {
      const snap = snapshot()
      const { clips } = get()
      let resolvedStart = explicitStart
      if (resolvedStart === undefined) {
        // Default: place after the last clip on this track
        const trackClips = clips.filter((c) => c.trackId === trackId)
        const lastEnd = trackClips.length
          ? Math.max(...trackClips.map((c) => c.startTime + c.duration - c.trimStart - c.trimEnd))
          : 0
        resolvedStart = lastEnd + 0.5
      }
      const clip: Clip = {
        id: nanoid(), trackId,
        filePath, fileName: name,
        startTime: resolvedStart,
        duration, trimStart: 0, trimEnd: 0,
        fadeIn: 0, fadeOut: 0, fadeInCurve: 0.5, fadeOutCurve: 0.5, crossfadeIn: 0, crossfadeOut: 0, volume: 1, automation: [],
      }
      set((s) => ({
        clips: computeCrossfades([...s.clips, clip]),
        ...historyPush(snap),
      }))
      return clip
    },

    addEmptyTrack: () => {
      const snap = snapshot()
      const { tracks } = get()
      const track: Track = {
        id: nanoid(),
        name: `Track ${tracks.length + 1}`,
        color: pickTrackColor(tracks.length),
        volume: 1, muted: false, solo: false,
        order: tracks.length,
      }
      set((s) => ({
        tracks: [...s.tracks, track],
        waveforms: s.waveforms,
        ...historyPush(snap),
      }))
      return track
    },

    addToABTracks: ({ name, filePath, duration, fadeIn: newFadeIn = 0 }) => {
      const snap = snapshot()
      const { tracks, clips } = get()

      // Sort by order so index 0 = Track A, index 1 = Track B
      const sorted = [...tracks].sort((a, b) => a.order - b.order)

      function trackEnd(trackId: string): number {
        const tc = clips.filter((c) => c.trackId === trackId)
        return tc.length
          ? Math.max(...tc.map((c) => c.startTime + c.duration - c.trimStart - c.trimEnd))
          : 0
      }

      const baseClip = {
        filePath, fileName: name,
        trimStart: 0, trimEnd: 0,
        fadeIn: newFadeIn, fadeOut: 0, fadeInCurve: 0.5, fadeOutCurve: 0.5,
        crossfadeIn: 0, crossfadeOut: 0, volume: 1, automation: [] as Clip['automation'],
      }

      let newTrack: Track | null = null
      let clip: Clip

      if (sorted.length === 0) {
        // Create Track A; clip starts at 0
        newTrack = { id: nanoid(), name: 'Track 1', color: pickTrackColor(0), volume: 1, muted: false, solo: false, order: 0 }
        clip = { id: nanoid(), trackId: newTrack.id, ...baseClip, startTime: 0, duration }
        set((s) => ({
          tracks: [...s.tracks, newTrack!],
          clips: computeCrossfades([...s.clips, clip]),
          waveforms: { ...s.waveforms, [filePath]: { trackId: newTrack!.id, peaks: [], loading: true } },
          ...historyPush(snap),
        }))
      } else if (sorted.length === 1) {
        // Create Track B; clip starts where Track A ends, pulled back by its own fadeIn to overlap
        const handoff = trackEnd(sorted[0].id)
        const startTime = Math.max(0, handoff - newFadeIn)
        newTrack = { id: nanoid(), name: 'Track 2', color: pickTrackColor(1), volume: 1, muted: false, solo: false, order: 1 }
        clip = { id: nanoid(), trackId: newTrack.id, ...baseClip, startTime, duration }
        set((s) => ({
          tracks: [...s.tracks, newTrack!],
          clips: computeCrossfades([...s.clips, clip]),
          ...historyPush(snap),
        }))
      } else {
        // Both tracks exist — place on whichever ends sooner, starting where the other ends,
        // pulled back by the new clip's fadeIn so it overlaps with the other track's fade-out
        const aEnd = trackEnd(sorted[0].id)
        const bEnd = trackEnd(sorted[1].id)
        const target = aEnd <= bEnd ? sorted[0] : sorted[1]
        const handoff = Math.max(aEnd, bEnd)
        const startTime = Math.max(0, handoff - newFadeIn)
        clip = { id: nanoid(), trackId: target.id, ...baseClip, startTime, duration }
        set((s) => ({
          clips: computeCrossfades([...s.clips, clip]),
          ...historyPush(snap),
        }))
      }

      return { clip, newTrack }
    },

    removeTrack: (trackId) => {
      const snap = snapshot()
      set((s) => {
        const waveforms = { ...s.waveforms }
        delete waveforms[trackId]
        return {
          tracks: s.tracks.filter((t) => t.id !== trackId),
          clips: computeCrossfades(s.clips.filter((c) => c.trackId !== trackId)),
          waveforms,
          ...historyPush(snap),
        }
      })
    },

    updateTrack: (trackId, patch) => {
      set((s) => ({
        tracks: s.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
        isDirty: true,
      }))
    },

    updateClip: (clipId, patch) => {
      const snap = snapshot()
      const BYPASS_KEYS = ['fadeIn', 'fadeOut', 'fadeInCurve', 'fadeOutCurve', 'automation', 'volume']
      const fadeOnly = Object.keys(patch).every((k) => BYPASS_KEYS.includes(k))
      set((s) => {
        const next = s.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c))
        return {
          clips: fadeOnly ? next : computeCrossfades(next),
          ...historyPush(snap),
        }
      })
    },

    healClipDuration: (clipId, fullDuration) => {
      if (!(fullDuration > 0)) return
      const snap = snapshot()
      set((s) => {
        const clip = s.clips.find((c) => c.id === clipId)
        if (!clip) return {}
        const oldEff = clip.duration - clip.trimStart - clip.trimEnd
        const newEff = fullDuration - clip.trimStart - clip.trimEnd
        // How much timeline space this clip now occupies that it didn't before.
        // Downstream clips were laid out as if the clip were `oldEff` long (≈0),
        // so shift everything that starts after it by the reclaimed span.
        const addedSpan = newEff - oldEff
        const S = clip.startTime
        const next = s.clips.map((c) => {
          if (c.id === clipId) return { ...c, duration: fullDuration }
          if (addedSpan > 0 && c.startTime > S) return { ...c, startTime: c.startTime + addedSpan }
          return c
        })
        return { clips: computeCrossfades(next), ...historyPush(snap) }
      })
    },

    // Silent update — no history push. Use during drag; call pushHistorySnapshot on mouseup.
    updateClipSilent: (clipId, patch) => {
      const BYPASS_KEYS = ['fadeIn', 'fadeOut', 'fadeInCurve', 'fadeOutCurve', 'automation', 'volume']
      const fadeOnly = Object.keys(patch).every((k) => BYPASS_KEYS.includes(k))
      set((s) => {
        const next = s.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c))
        return { clips: fadeOnly ? next : computeCrossfades(next), isDirty: true }
      })
    },

    // Commit a pre-captured snapshot as a single undo step (call once on drag end).
    // A plain click ends here too, with nothing changed: that isn't an edit.
    pushHistorySnapshot: (snap) => {
      if (snap.tracks === get().tracks && snap.clips === get().clips) return
      set((s) => ({
        past: [...s.past.slice(-(MAX_HISTORY - 1)), snap],
        future: [],
        isDirty: true,
      }))
    },

    removeClip: (clipId) => {
      const snap = snapshot()
      set((s) => ({
        clips: computeCrossfades(s.clips.filter((c) => c.id !== clipId)),
        selectedClipId: s.selectedClipId === clipId ? null : s.selectedClipId,
        selectedClipIds: s.selectedClipIds.filter((id) => id !== clipId),
        ...historyPush(snap),
      }))
    },

    removeClips: (clipIds) => {
      const snap = snapshot()
      const idSet = new Set(clipIds)
      set((s) => ({
        clips: computeCrossfades(s.clips.filter((c) => !idSet.has(c.id))),
        selectedClipId: idSet.has(s.selectedClipId ?? '') ? null : s.selectedClipId,
        selectedClipIds: [],
        ...historyPush(snap),
      }))
    },

    splitClip: (clipId, splitTime) => {
      const clip = get().clips.find((c) => c.id === clipId)
      if (!clip) return
      const eff = clip.duration - clip.trimStart - clip.trimEnd
      const clipEnd = clip.startTime + eff
      if (splitTime <= clip.startTime + 0.1 || splitTime >= clipEnd - 0.1) return
      const snap = snapshot()
      const leftDuration = splitTime - clip.startTime
      const leftClip: Clip = {
        ...clip,
        trimEnd: clip.trimEnd + (eff - leftDuration),
        fadeOut: 0, crossfadeOut: 0,
      }
      const rightClip: Clip = {
        ...clip,
        id: nanoid(),
        startTime: splitTime,
        trimStart: clip.trimStart + leftDuration,
        fadeIn: 0, crossfadeIn: 0,
      }
      set((s) => ({
        clips: computeCrossfades(s.clips.map((c) => c.id === clipId ? leftClip : c).concat(rightClip)),
        selectedClipId: rightClip.id,
        ...historyPush(snap),
      }))
    },

    duplicateClip: (clipId) => {
      const snap = snapshot()
      const clip = get().clips.find((c) => c.id === clipId)
      if (!clip) return
      const eff = clip.duration - clip.trimStart - clip.trimEnd
      const newClip: Clip = { ...clip, id: nanoid(), startTime: clip.startTime + eff + 0.5 }
      set((s) => ({
        clips: computeCrossfades([...s.clips, newClip]),
        ...historyPush(snap),
      }))
    },

    copyClip: (clipId) => {
      const clip = get().clips.find((c) => c.id === clipId)
      if (clip) set({ copiedClip: clip })
    },

    pasteClip: (atTime, targetTrackId?) => {
      const { copiedClip } = get()
      if (!copiedClip) return
      const snap = snapshot()
      const newClip: Clip = {
        ...copiedClip,
        id: nanoid(),
        startTime: atTime,
        trackId: targetTrackId ?? copiedClip.trackId,
      }
      set((s) => ({
        clips: computeCrossfades([...s.clips, newClip]),
        selectedClipId: newClip.id,
        ...historyPush(snap),
      }))
    },

    setWaveform: (filePath, data) => {
      set((s) => ({
        waveforms: { ...s.waveforms, [filePath]: { ...s.waveforms[filePath], ...data } },
      }))
    },

    selectClip: (clipId, addToSelection = false) => {
      if (!addToSelection || clipId === null) {
        set({ selectedClipId: clipId, selectedClipIds: clipId ? [clipId] : [] })
        return
      }
      set((s) => {
        const already = s.selectedClipIds.includes(clipId)
        const next = already
          ? s.selectedClipIds.filter((id) => id !== clipId)
          : [...s.selectedClipIds, clipId]
        // When adding to selection don't touch selectedClipId (keeps the
        // properties panel stable). Only reassign it when the clip that owns
        // the panel is being removed from the selection.
        const selectedClipId =
          already && s.selectedClipId === clipId
            ? (next[next.length - 1] ?? null)
            : s.selectedClipId
        return { selectedClipId, selectedClipIds: next }
      })
    },
    selectTrack: (trackId) => set({ selectedTrackId: trackId }),

    setTrackHeight: (trackId, height) => set((s) => ({
      trackHeights: { ...s.trackHeights, [trackId]: height },
      isDirty: true,
    })),

    setLaneHeight: (trackId, height) => set((s) => ({
      laneHeights: { ...s.laneHeights, [trackId]: height },
      isDirty: true,
    })),

    updateSegment: (id, patch) => set((s) => ({
      segments: s.segments.map((seg) => seg.id === id ? { ...seg, ...patch } : seg),
      isDirty: true,
    })),
    updateSegments: (updates) => set((s) => {
      const patchMap = new Map(updates.map((u) => [u.id, u.patch]))
      return { segments: s.segments.map((seg) => patchMap.has(seg.id) ? { ...seg, ...patchMap.get(seg.id) } : seg), isDirty: true }
    }),
    addSegment: (seg) => set((s) => ({ segments: [...s.segments, seg], isDirty: true })),
    removeSegment: (id) => set((s) => {
      const sorted = [...s.segments].sort((a, b) => a.startTime - b.startTime)
      const idx = sorted.findIndex((seg) => seg.id === id)
      const deleted = sorted[idx]
      const next = sorted[idx + 1] ?? null
      return {
        segments: s.segments
          .filter((seg) => seg.id !== id)
          .map((seg) => seg.id === next?.id ? { ...seg, startTime: deleted.startTime } : seg),
        isDirty: true,
      }
    }),
    setSegmentLaneHeight: (h) => set({ segmentLaneHeight: Math.max(20, Math.min(120, h)), isDirty: true }),
    setSegmentLaneCollapsed: (v) => set({ segmentLaneCollapsed: v }),

    loadSnapshot: ({ tracks, clips, segments, segmentLaneHeight, segmentLaneCollapsed, sessionLabel, trackHeights, laneHeights }, { filePath = null, dirty = false } = {}) => {
      set({ tracks, clips, segments: segments ?? [], segmentLaneHeight: segmentLaneHeight ?? 36, segmentLaneCollapsed: segmentLaneCollapsed ?? false, sessionLabel: sessionLabel ?? '', trackHeights: trackHeights ?? {}, laneHeights: laneHeights ?? {}, past: [], future: [], currentFilePath: filePath, isDirty: dirty, selectedClipId: null, selectedClipIds: [] })
    },

    annotateClip: (clipId, meta) => set((s) => ({
      clips: s.clips.map((c) => (c.id === clipId ? { ...c, ...meta } : c)),
    })),

    completeClip: (clipId, patch) => set((s) => {
      const fill = (clips: Clip[]): Clip[] =>
        clips.some((c) => c.id === clipId) ? clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)) : clips
      const fillAll = (steps: Snapshot[]): Snapshot[] => steps.map((step) => ({ ...step, clips: fill(step.clips) }))
      const clips = fill(s.clips)
      return { clips, past: fillAll(s.past), future: fillAll(s.future), isDirty: s.isDirty || clips !== s.clips }
    }),

    relinkClips: (pathById) => set((s) => {
      const waveforms = { ...s.waveforms }
      const clips = s.clips.map((c) => {
        const filePath = pathById.get(c.id)
        if (!filePath || filePath === c.filePath) return c
        if (waveforms[c.filePath]) waveforms[filePath] = waveforms[c.filePath]
        return { ...c, filePath }
      })
      return { clips, waveforms }
    }),

    newSession: () => {
      const t1: Track = { id: nanoid(), name: 'Track 1', color: pickTrackColor(0), volume: 1, muted: false, solo: false, order: 0 }
      const t2: Track = { id: nanoid(), name: 'Track 2', color: pickTrackColor(1), volume: 1, muted: false, solo: false, order: 1 }
      set({
        tracks: [t1, t2],
        clips: [],
        segments: [],
        segmentLaneHeight: 36,
        segmentLaneCollapsed: false,
        trackHeights: {},
        laneHeights: {},
        sessionLabel: '',
        waveforms: {
          [t1.id]: { trackId: t1.id, peaks: [], loading: false },
          [t2.id]: { trackId: t2.id, peaks: [], loading: false },
        },
        selectedClipId: null,
        selectedClipIds: [],
        selectedTrackId: null,
        currentFilePath: null,
        past: [],
        future: [],
        isDirty: false,
      })
    },

    setCurrentFile: (filePath) => set({ currentFilePath: filePath }),

    setSessionLabel: (label) => set({ sessionLabel: label, isDirty: true }),

    markClean: () => set({ isDirty: false }),
  }
})
