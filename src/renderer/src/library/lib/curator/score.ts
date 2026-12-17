import type { LibraryFile } from '../../types'
import { BREATHWORK_PHASES } from '../../types'
import { displayedArtist } from '../libraryTrackDisplay'
import { ARC_METRICS } from './types'
import type { ArcMetric, CuratorPhase, MetricTargets } from './types'

/** Weights of each score component. They sum to 1, so a score stays in 0–1. */
export const SCORE_WEIGHTS = {
  fit: 0.55,
  phaseTag: 0.15,
  continuity: 0.1,
  freshness: 0.1,
  rating: 0.05,
  duration: 0.05,
} as const

/** Neutral fit for a track with no audio features: neither rewarded nor sunk. */
export const NO_DATA_FIT = 0.5

// Steps between neighbouring tracks up to these sizes cost nothing; continuity
// falls to 0 at twice the size.
const MAX_ACTIVATION_STEP = 0.25
const MAX_TEMPO_STEP = 15

/** Playable length in seconds, honouring the file's clip start/end points. */
export function playableSec(f: LibraryFile): number {
  const startSec = (f.clipStartMs ?? 0) / 1000
  const endSec = f.clipEndMs != null ? f.clipEndMs / 1000 : f.duration
  return Math.max(0, Math.min(endSec, f.duration) - startSec)
}

/** Individual artists credited on a track, lowercased, for spacing rules.
 *  Collaborations are split, so "Max Richter, Daniel Hope" clashes with
 *  "Max Richter". Empty when unknown (never clumps). */
export function artistNames(f: LibraryFile): string[] {
  const a = displayedArtist(f)
  if (a === '—') return []
  return a
    .toLowerCase()
    .split(/\s*(?:,|;|&|\/|\bfeat\.?|\bft\.?|\bvs\.?|\bx\b|\band\b)\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Title with the track number, extension, bracketed parts and " - …" suffix
 *  removed: "04 Venia.wav" → "venia", "Fallen - Ben Lukas Boysen Rework" → "fallen". */
export function baseTitle(f: LibraryFile): string {
  const raw = f.trackTitle || f.fileName.replace(/\.[a-z0-9]{2,4}$/i, '')
  return raw
    .toLowerCase()
    .replace(/^\d{1,3}[\s.\-_]+/, '')
    .replace(/[([{].*?[)\]}]/g, ' ')
    .replace(/\s+-\s+.*$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Keys identifying the same song across files: library duplicates share an
 *  MFB track id, and versions or remixes share a base title. A set never holds
 *  two tracks with a key in common. */
export function songKeys(f: LibraryFile): string[] {
  const keys: string[] = []
  if (f.mfbTrackId != null) keys.push(`mfb:${f.mfbTrackId}`)
  const title = baseTitle(f)
  if (title.length >= 3) keys.push(`title:${title}`)
  return keys
}

function metricValue(f: LibraryFile, m: ArcMetric): number | null {
  const v = f.audioFeatures?.[m]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/** Phase targets at a position p (0–1) through the phase. A metric set at only
 *  one end is held constant; a metric set at neither isn't returned. */
export function targetsAt(phase: CuratorPhase, p: number): MetricTargets {
  const t = Math.max(0, Math.min(1, p))
  const out: MetricTargets = {}
  for (const { key } of ARC_METRICS) {
    const a = phase.start[key]
    const b = phase.end[key]
    if (a == null && b == null) continue
    const from = a ?? b!
    const to = b ?? a!
    out[key] = from + (to - from) * t
  }
  return out
}

/** Mean closeness (1 − |value − target|) over the targeted metrics. Unlike the
 *  feel EQ's fuzzy AND, one slightly-off metric shouldn't sink a track on an arc.
 *  Returns null when the track has none of the targeted metrics. */
export function featureFit(f: LibraryFile, targets: MetricTargets): number | null {
  let sum = 0
  let n = 0
  for (const [k, target] of Object.entries(targets) as [ArcMetric, number][]) {
    const v = metricValue(f, k)
    if (v == null) continue
    sum += 1 - Math.abs(v - target)
    n++
  }
  return n === 0 ? null : sum / n
}

/** The worst closeness over the targeted metrics: how far the track's furthest
 *  metric sits from its target. Null when the track has none of them. Used to
 *  judge whether a track fits a phase well, where the mean is too forgiving —
 *  even random features average about 0.66 closeness. */
export function featureFloor(f: LibraryFile, targets: MetricTargets): number | null {
  let worst: number | null = null
  for (const [k, target] of Object.entries(targets) as [ArcMetric, number][]) {
    const v = metricValue(f, k)
    if (v == null) continue
    const c = 1 - Math.abs(v - target)
    worst = worst == null ? c : Math.min(worst, c)
  }
  return worst
}

/** True when the track carries one of the phase's preferred MFB hour phases,
 *  either as its breathworkPhase or as the matching tag label. */
export function matchesPhaseTag(f: LibraryFile, phase: CuratorPhase): boolean {
  const prefer = phase.preferPhase
  if (!prefer || prefer.length === 0) return false
  if (f.breathworkPhase && prefer.includes(f.breathworkPhase)) return true
  const labels = BREATHWORK_PHASES.filter((p) => prefer.includes(p.value)).map((p) => p.label.toLowerCase())
  return f.tags.some((t) => labels.includes(t.toLowerCase()))
}

function stepScore(delta: number, free: number): number {
  if (delta <= free) return 1
  return Math.max(0, 1 - (delta - free) / free)
}

/** 1 for a smooth hand-over from `prev`, falling for big jumps in activation or
 *  tempo. Unknown data on either side counts as smooth. */
export function continuity(prev: LibraryFile | null, f: LibraryFile): number {
  if (!prev) return 1
  let score = 1
  const a0 = metricValue(prev, 'activation_intensity')
  const a1 = metricValue(f, 'activation_intensity')
  if (a0 != null && a1 != null) score = Math.min(score, stepScore(Math.abs(a1 - a0), MAX_ACTIVATION_STEP))
  const t0 = prev.audioFeatures?.tempo
  const t1 = f.audioFeatures?.tempo
  if (t0 && t1) score = Math.min(score, stepScore(Math.abs(t1 - t0), MAX_TEMPO_STEP))
  return score
}

/** 0 if played in the last session, rising to 1 at four or more sessions ago. */
export function freshness(sessionsAgo: number | undefined): number {
  if (sessionsAgo == null) return 1
  return Math.max(0, Math.min(1, (sessionsAgo - 1) / 3))
}

export interface ScoreContext {
  phase: CuratorPhase
  targets: MetricTargets
  prev: LibraryFile | null
  sessionsAgo: number | undefined
  /** How well the track's length suits the time left in the phase, 0–1. */
  durationFit: number
}

export interface ScoredCandidate {
  file: LibraryFile
  score: number
  fit: number
  noFeatures: boolean
  phaseTag: boolean
  reasons: string[]
}

export function scoreCandidate(f: LibraryFile, ctx: ScoreContext): ScoredCandidate {
  const rawFit = featureFit(f, ctx.targets)
  const noFeatures = rawFit == null
  const fit = rawFit ?? NO_DATA_FIT
  const phaseTag = matchesPhaseTag(f, ctx.phase)
  const cont = continuity(ctx.prev, f)
  const fresh = freshness(ctx.sessionsAgo)
  const rating = Math.max(0, Math.min(5, f.rating || 0)) / 5

  const score =
    SCORE_WEIGHTS.fit * fit +
    SCORE_WEIGHTS.phaseTag * (phaseTag ? 1 : 0) +
    SCORE_WEIGHTS.continuity * cont +
    SCORE_WEIGHTS.freshness * fresh +
    SCORE_WEIGHTS.rating * rating +
    SCORE_WEIGHTS.duration * ctx.durationFit

  return { file: f, score, fit, noFeatures, phaseTag, reasons: describe(f, ctx, { noFeatures, phaseTag, cont }) }
}

/** Short, human-readable reasons shown next to a pick. */
function describe(
  f: LibraryFile,
  ctx: ScoreContext,
  s: { noFeatures: boolean; phaseTag: boolean; cont: number },
): string[] {
  const reasons: string[] = []
  if (s.noFeatures) {
    reasons.push('no audio data')
  } else {
    for (const { key, short } of ARC_METRICS) {
      const target = ctx.targets[key]
      const v = metricValue(f, key)
      if (target == null || v == null) continue
      reasons.push(`${short} ${v.toFixed(2)} (target ${target.toFixed(2)})`)
    }
  }
  if (s.phaseTag) {
    const label = BREATHWORK_PHASES.find((p) => p.value === f.breathworkPhase)?.label
    reasons.push(label ? `${label} tag` : 'phase tag')
  }
  if (ctx.sessionsAgo != null) {
    reasons.push(ctx.sessionsAgo === 1 ? 'played last session' : `played ${ctx.sessionsAgo} sessions ago`)
  }
  if (s.cont < 0.5) reasons.push('big step from previous track')
  return reasons
}
