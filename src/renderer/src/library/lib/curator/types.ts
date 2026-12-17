import type { BreathworkPhase, LibraryFile } from '../../types'

/** Audio features an arc can target — the four the feel EQ and Mix's energy arc lane use. */
export type ArcMetric = 'affective_intensity' | 'activation_intensity' | 'tension' | 'spaciousness'

export const ARC_METRICS: { key: ArcMetric; label: string; short: string }[] = [
  { key: 'affective_intensity', label: 'Affective intensity', short: 'affective' },
  { key: 'activation_intensity', label: 'Activating intensity', short: 'activation' },
  { key: 'tension', label: 'Tension', short: 'tension' },
  { key: 'spaciousness', label: 'Spaciousness', short: 'spaciousness' },
]

export type MetricTargets = Partial<Record<ArcMetric, number>>

/** One section of a journey. Targets ramp linearly from `start` to `end`
 *  across the phase; a metric given in neither isn't scored in this phase. */
export interface CuratorPhase {
  id: string
  name: string
  /** Fraction of the set's total length. A template's phases sum to 1. */
  share: number
  start: MetricTargets
  end: MetricTargets
  /** Tracks tagged with one of these MFB hour phases score a bonus. */
  preferPhase?: BreathworkPhase[]
  /** When set, only tracks carrying at least one of these tags are eligible. */
  includeTags?: string[]
  /** Tracks carrying any of these tags are never picked for this phase. */
  excludeTags?: string[]
  /** Tracks faster than this (bpm, from audio features) are never picked. */
  maxTempo?: number
}

export interface CuratorArc {
  id: string
  name: string
  defaultMinutes: number
  phases: CuratorPhase[]
}

/** Keep a track at a position (0-based) within a phase across regenerations. */
export interface CuratorLock {
  fileId: string
  phaseId: string
  index: number
}

/** Never pick a track — anywhere, or only in one phase. */
export interface CuratorBan {
  fileId: string
  phaseId?: string
}

export interface GenerateInput {
  arc: CuratorArc
  totalSec: number
  /** Candidate tracks, already narrowed by any global tag or folder filter. */
  pool: LibraryFile[]
  locks?: CuratorLock[]
  bans?: CuratorBan[]
  /** fileId → how many recorded sessions ago it last played (1 = the last one). */
  recentFileIds?: Map<string, number>
  /** Crossfade length: consecutive tracks overlap by this much. */
  fadeSec: number
  seed: number
  /** Pick at random among this many best-scoring candidates. Default 5. */
  variety?: number
  /** Regenerate only this phase, keeping every other phase from `previous`. */
  onlyPhaseId?: string
  previous?: CuratorPlan
}

export interface PlannedTrack {
  fileId: string
  phaseId: string
  /** Where the track starts on the set's timeline, after crossfade overlaps. */
  startSec: number
  /** Playable length (honours the file's clip start/end points). */
  lengthSec: number
  locked: boolean
  /** Overall score, 0–1. */
  score: number
  /** Closeness to the arc's targets, 0–1 (0.5 when the track has no feature data). */
  fit: number
  reasons: string[]
  noFeatures: boolean
}

export interface PhaseReport {
  phaseId: string
  startSec: number
  endSec: number
  /** Eligible tracks when the phase began (unused, passing its filters). */
  candidates: number
  /** Of those, how many sit within 0.2 of every mid-phase target. */
  goodCandidates: number
  /** Mean fit of the tracks chosen for the phase. */
  meanFit: number
  /** Too few good candidates — the library is thin here. */
  thin: boolean
}

export interface CuratorPlan {
  arcId: string
  seed: number
  tracks: PlannedTrack[]
  phases: PhaseReport[]
  totalSec: number
}
