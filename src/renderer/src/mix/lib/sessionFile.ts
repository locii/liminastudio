import type { Track, Clip, Segment } from '../types'

/**
 * The contents of a `.limina` file. This is the only place that decides which
 * fields are saved: every save, autosave, collect and export goes through
 * serializeSession, so adding a field here covers all of them.
 */
export interface SessionData {
  tracks: Track[]
  clips: Clip[]
  segments?: Segment[]
  segmentLaneHeight?: number
  segmentLaneCollapsed?: boolean
  sessionLabel?: string
  trackHeights?: Record<string, number>
  laneHeights?: Record<string, number>
}

export function serializeSession(s: Required<SessionData>): string {
  return JSON.stringify(pickSession(s), null, 2)
}

/** Autosaves also record which file the work belongs to, so a restored mix
 *  saves back to its own project. */
export function serializeAutosave(s: Required<SessionData> & { currentFilePath: string | null }): string {
  return JSON.stringify({ ...pickSession(s), sourceFilePath: s.currentFilePath }, null, 2)
}

/** Read a session, throwing a readable error if it isn't one. */
export function parseSession(json: string): SessionData {
  return pickSession(parseObject(json))
}

export function parseAutosave(json: string): { session: SessionData; sourceFilePath: string | null } {
  const raw = parseObject(json)
  const { sourceFilePath } = raw as { sourceFilePath?: unknown }
  return {
    session: pickSession(raw),
    sourceFilePath: typeof sourceFilePath === 'string' ? sourceFilePath : null,
  }
}

/** True when closing or replacing the mix would lose something. An untouched
 *  empty session doesn't count. */
export function hasUnsavedWork(s: {
  isDirty: boolean
  currentFilePath: string | null
  clips: readonly unknown[]
  segments: readonly unknown[]
}): boolean {
  return s.isDirty && (s.currentFilePath !== null || s.clips.length > 0 || s.segments.length > 0)
}

function pickSession(s: SessionData): SessionData {
  const { tracks, clips, segments, segmentLaneHeight, segmentLaneCollapsed, sessionLabel, trackHeights, laneHeights } = s
  return { tracks, clips, segments, segmentLaneHeight, segmentLaneCollapsed, sessionLabel, trackHeights, laneHeights }
}

function parseObject(json: string): SessionData {
  let raw: unknown
  try { raw = JSON.parse(json) } catch { throw new Error('This file is not a readable Limina session') }
  const s = raw as Partial<SessionData> | null
  if (!s || typeof s !== 'object' || !Array.isArray(s.tracks) || !Array.isArray(s.clips)) {
    throw new Error('This file is not a Limina session')
  }
  return s as SessionData
}
