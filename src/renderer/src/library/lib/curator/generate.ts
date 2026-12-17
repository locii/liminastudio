import type { LibraryFile } from '../../types'
import { artistNames, featureFit, featureFloor, matchesPhaseTag, playableSec, scoreCandidate, songKeys, targetsAt } from './score'
import type { ScoredCandidate } from './score'
import type { CuratorLock, CuratorPhase, CuratorPlan, GenerateInput, PhaseReport, PlannedTrack } from './types'

const DEFAULT_VARIETY = 5
/** A phase is done once less than this is left in it. */
const PHASE_TOLERANCE_SEC = 90
/** The same artist can't appear again within this many tracks. */
const ARTIST_GAP = 3
/** Shorter tracks (interludes, or dataless files reading as ~0s) are never
 *  picked for an open slot. A locked track can be any length. */
const MIN_TRACK_SEC = 90
/** A track fits a phase well when every targeted metric is within 0.2 of target. */
const GOOD_FLOOR = 0.8
/** A phase with fewer good candidates than this is reported as thin. */
const THIN_BELOW = 8
/** Enter "closing" mode — pick for length — when less than this many typical
 *  tracks' worth of time is left in the phase. */
const CLOSING_TRACKS = 1.5

/** Small, fast seeded PRNG (mulberry32): the same seed always gives the same draft. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface PhaseWindow {
  phase: CuratorPhase
  start: number
  end: number
}

/** Split the set's length into phase windows by share. Shares are normalised,
 *  so an edited arc whose shares don't quite sum to 1 still fills the set. */
export function phaseWindows(phases: CuratorPhase[], totalSec: number): PhaseWindow[] {
  const sum = phases.reduce((n, p) => n + Math.max(0, p.share), 0) || 1
  let acc = 0
  return phases.map((phase) => {
    const start = (acc / sum) * totalSec
    acc += Math.max(0, phase.share)
    return { phase, start, end: (acc / sum) * totalSec }
  })
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/**
 * Draft a set along `input.arc` from `input.pool`. Pure: reads nothing but its
 * input, so it's deterministic per seed and unit-testable.
 *
 * Greedy, phase by phase: locked tracks keep their positions, and each open slot
 * is filled by scoring every eligible track against the arc's targets at the
 * point the track would sit, then picking at random among the best few. Near a
 * phase boundary it picks for length, so phases land close to their share.
 */
export function generatePlan(input: GenerateInput): CuratorPlan {
  const { arc, totalSec, fadeSec } = input
  const variety = Math.max(1, input.variety ?? DEFAULT_VARIETY)
  const rng = seededRandom(input.seed)
  const recent = input.recentFileIds ?? new Map<string, number>()
  const fileById = new Map(input.pool.map((f) => [f.id, f]))
  const songsOf = new Map(input.pool.map((f) => [f.id, songKeys(f)]))
  const artistsOf = new Map(input.pool.map((f) => [f.id, artistNames(f)]))

  const regenOnly = input.onlyPhaseId && input.previous ? input.onlyPhaseId : null
  const previous = regenOnly ? input.previous! : null

  const advanceOf = (f: LibraryFile): number => {
    const len = playableSec(f)
    return Math.max(len * 0.5, len - fadeSec)
  }

  // Everything that must not be picked by an open slot: tracks kept from other
  // phases when regenerating one, and every locked track (so an earlier phase
  // can't take a track locked further on).
  const reserved = new Set<string>()
  if (previous) for (const t of previous.tracks) if (t.phaseId !== regenOnly) reserved.add(t.fileId)
  const locks = (input.locks ?? []).filter((l) => fileById.has(l.fileId) && (!regenOnly || l.phaseId === regenOnly))
  for (const l of locks) reserved.add(l.fileId)
  // …and other copies or versions of those songs.
  const reservedSongs = new Set([...reserved].flatMap((id) => songsOf.get(id) ?? []))

  const bannedEverywhere = new Set<string>()
  const bannedIn = new Map<string, Set<string>>()
  for (const b of input.bans ?? []) {
    if (!b.phaseId) bannedEverywhere.add(b.fileId)
    else {
      const set = bannedIn.get(b.phaseId) ?? new Set<string>()
      set.add(b.fileId)
      bannedIn.set(b.phaseId, set)
    }
  }

  const playable = input.pool.filter((f) => playableSec(f) >= MIN_TRACK_SEC)
  const typicalAdvance = median(playable.map(advanceOf)) || 300

  const windows = phaseWindows(arc.phases, totalSec)
  const used = new Set<string>()
  const usedSongs = new Set<string>()
  const sameSongUsed = (f: LibraryFile): boolean => songsOf.get(f.id)!.some((k) => usedSongs.has(k))
  const markUsed = (f: LibraryFile): void => {
    used.add(f.id)
    for (const k of songsOf.get(f.id)!) usedSongs.add(k)
  }
  const chosen: LibraryFile[] = []
  const tracks: PlannedTrack[] = []
  const reports: PhaseReport[] = []
  let cursor = 0 // where the next track starts

  const place = (f: LibraryFile, phaseId: string, s: ScoredCandidate, locked: boolean): void => {
    tracks.push({
      fileId: f.id,
      phaseId,
      startSec: cursor,
      lengthSec: playableSec(f),
      locked,
      score: s.score,
      fit: s.fit,
      reasons: locked ? ['locked', ...s.reasons] : s.reasons,
      noFeatures: s.noFeatures,
    })
    markUsed(f)
    chosen.push(f)
    cursor += advanceOf(f)
  }

  windows.forEach((w, wi) => {
    const phaseId = w.phase.id
    const phaseStart = cursor
    const isLast = wi === windows.length - 1
    // The last track plays out in full rather than crossfading, so aim the last
    // phase's final start a fade-length early to end on the set's total.
    const phaseEnd = isLast ? w.end - fadeSec : w.end
    const span = Math.max(1, w.end - w.start)
    const firstTrack = tracks.length

    // Regenerating another phase: keep this one's tracks, only re-time them.
    if (previous && phaseId !== regenOnly) {
      for (const t of previous.tracks.filter((x) => x.phaseId === phaseId)) {
        const f = fileById.get(t.fileId)
        if (!f) continue
        tracks.push({ ...t, startSec: cursor })
        markUsed(f)
        chosen.push(f)
        cursor += advanceOf(f)
      }
      const prevReport = previous.phases.find((r) => r.phaseId === phaseId)
      reports.push({
        ...(prevReport ?? { phaseId, candidates: 0, goodCandidates: 0, meanFit: 0, thin: false }),
        startSec: phaseStart,
        endSec: cursor,
      })
      return
    }

    const banned = bannedIn.get(phaseId)
    const eligible = playable.filter((f) => {
      if (used.has(f.id) || reserved.has(f.id) || bannedEverywhere.has(f.id) || banned?.has(f.id)) return false
      if (songsOf.get(f.id)!.some((k) => reservedSongs.has(k))) return false
      const p = w.phase
      const tagHit = !!p.includeTags?.length && f.tags.some((t) => p.includeTags!.includes(t))
      if (p.includeTags?.length && !tagHit) return false
      if (p.excludeTags?.length && f.tags.some((t) => p.excludeTags!.includes(t))) return false
      if (p.maxTempo && f.audioFeatures?.tempo && f.audioFeatures.tempo > p.maxTempo) return false
      // Without feature data there's nothing to place a track on the arc by,
      // so it needs a phase tag or an explicit tag match to qualify.
      const hasData = featureFit(f, targetsAt(p, 0.5)) != null
      return hasData || tagHit || matchesPhaseTag(f, p)
    })

    const midTargets = targetsAt(w.phase, 0.5)
    const goodCandidates = eligible.filter((f) => (featureFloor(f, midTargets) ?? 0) >= GOOD_FLOOR).length

    const lockQueue: CuratorLock[] = locks.filter((l) => l.phaseId === phaseId).sort((a, b) => a.index - b.index)

    const scoreFor = (f: LibraryFile, closingGap: number | null): ScoredCandidate => {
      const adv = advanceOf(f)
      const remaining = phaseEnd - cursor
      const p = (cursor + adv / 2 - w.start) / span
      const durationFit =
        closingGap != null
          ? Math.max(0, 1 - Math.abs(adv - remaining) / typicalAdvance)
          : adv > remaining + PHASE_TOLERANCE_SEC ? 0.5 : 1
      return scoreCandidate(f, {
        phase: w.phase,
        targets: targetsAt(w.phase, p),
        prev: chosen[chosen.length - 1] ?? null,
        sessionsAgo: recent.get(f.id),
        durationFit,
      })
    }

    for (let slot = 0; ; slot++) {
      if (lockQueue.length > 0 && lockQueue[0].index <= slot) {
        const f = fileById.get(lockQueue.shift()!.fileId)!
        place(f, phaseId, scoreFor(f, null), true)
        continue
      }

      const remaining = phaseEnd - cursor
      if (remaining <= PHASE_TOLERANCE_SEC) break

      let cands = eligible.filter((f) => !used.has(f.id) && !sameSongUsed(f))
      const recentArtists = new Set(chosen.slice(-ARTIST_GAP).flatMap((f) => artistsOf.get(f.id) ?? []))
      const spaced = cands.filter((f) => !artistsOf.get(f.id)!.some((a) => recentArtists.has(a)))
      if (spaced.length > 0) cands = spaced
      if (cands.length === 0) break

      // Near the boundary, only consider tracks that land the phase close to
      // its end, so phases keep their shares and the set its total length.
      let closingGap: number | null = null
      if (remaining < typicalAdvance * CLOSING_TRACKS) {
        closingGap = Math.min(...cands.map((f) => Math.abs(advanceOf(f) - remaining)))
        const limit = closingGap + PHASE_TOLERANCE_SEC
        cands = cands.filter((f) => Math.abs(advanceOf(f) - remaining) <= limit)
      }

      const ranked = cands
        .map((f) => scoreFor(f, closingGap))
        .sort((a, b) => b.score - a.score || (a.file.id < b.file.id ? -1 : 1))
      const pick = ranked[Math.floor(rng() * Math.min(variety, ranked.length))]
      place(pick.file, phaseId, pick, false)
    }

    // Locks positioned past where the phase filled up still belong to it.
    for (const l of lockQueue) {
      const f = fileById.get(l.fileId)!
      place(f, phaseId, scoreFor(f, null), true)
    }

    const phaseTracks = tracks.slice(firstTrack)
    reports.push({
      phaseId,
      startSec: phaseStart,
      endSec: cursor,
      candidates: eligible.length,
      goodCandidates,
      meanFit: phaseTracks.length ? phaseTracks.reduce((n, t) => n + t.fit, 0) / phaseTracks.length : 0,
      thin: goodCandidates < THIN_BELOW,
    })
  })

  const last = tracks[tracks.length - 1]
  return {
    arcId: arc.id,
    seed: input.seed,
    tracks,
    phases: reports,
    totalSec: last ? last.startSec + last.lengthSec : 0,
  }
}
