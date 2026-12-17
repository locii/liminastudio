import { describe, expect, it } from 'vitest'
import { generatePlan, phaseWindows } from './generate'
import { recentFileIds } from './history'
import { artistNames, songKeys } from './score'
import { CURATOR_TEMPLATES, curatorTemplate } from './templates'
import { features, makeFile, syntheticLibrary } from './testLibrary'
import type { GenerateInput } from './types'
import type { MixSession } from '../../store/libraryStore'

const library = syntheticLibrary(600)
const byId = new Map(library.map((f) => [f.id, f]))
const arc = curatorTemplate('holotropic-3h')!
const base: GenerateInput = { arc, totalSec: 180 * 60, pool: library, fadeSec: 20, seed: 42 }

const ids = (input: GenerateInput): string[] => generatePlan(input).tracks.map((t) => t.fileId)
const meanActivation = (fileIds: string[]): number =>
  fileIds.reduce((n, id) => n + (byId.get(id)!.audioFeatures?.activation_intensity ?? 0.5), 0) / fileIds.length

describe('templates', () => {
  it('have phase shares summing to 1 and unique phase ids', () => {
    for (const t of CURATOR_TEMPLATES) {
      expect(t.phases.reduce((n, p) => n + p.share, 0)).toBeCloseTo(1)
      expect(new Set(t.phases.map((p) => p.id)).size).toBe(t.phases.length)
    }
  })
})

describe('generatePlan', () => {
  it('is deterministic per seed and varies across seeds', () => {
    expect(ids(base)).toEqual(ids(base))
    expect(ids({ ...base, seed: 43 })).not.toEqual(ids(base))
  })

  it.each(CURATOR_TEMPLATES.flatMap((t) => [90, 120, 180, 200].map((m) => [t.id, m] as const)))(
    '%s at %i min lands within 2 minutes of the target length',
    (id, minutes) => {
      const plan = generatePlan({ ...base, arc: curatorTemplate(id)!, totalSec: minutes * 60 })
      expect(Math.abs(plan.totalSec - minutes * 60)).toBeLessThanOrEqual(120)
    },
  )

  it('ends each phase near its share of the set', () => {
    const plan = generatePlan(base)
    const windows = phaseWindows(arc.phases, base.totalSec)
    plan.phases.slice(0, -1).forEach((r, i) => {
      expect(Math.abs(r.endSec - windows[i].end)).toBeLessThanOrEqual(180)
    })
  })

  it('never repeats a track or clumps an artist within three tracks', () => {
    const plan = generatePlan(base)
    const fileIds = plan.tracks.map((t) => t.fileId)
    expect(new Set(fileIds).size).toBe(fileIds.length)
    const artists = fileIds.map((id) => artistNames(byId.get(id)!))
    artists.forEach((names, i) => {
      for (const earlier of artists.slice(Math.max(0, i - 3), i)) {
        expect(earlier.filter((a) => names.includes(a))).toEqual([])
      }
    })
  })

  it('follows the arc: the peak runs hotter than the landing', () => {
    const plan = generatePlan(base)
    const inPhase = (id: string) => plan.tracks.filter((t) => t.phaseId === id).map((t) => t.fileId)
    expect(meanActivation(inPhase('peak'))).toBeGreaterThan(meanActivation(inPhase('landing')) + 0.4)
  })

  it('keeps locked tracks at their positions and nowhere else', () => {
    const lockId = 't7'
    const plan = generatePlan({ ...base, locks: [{ fileId: lockId, phaseId: 'peak', index: 1 }] })
    const peak = plan.tracks.filter((t) => t.phaseId === 'peak')
    expect(peak[1].fileId).toBe(lockId)
    expect(peak[1].locked).toBe(true)
    expect(plan.tracks.filter((t) => t.fileId === lockId)).toHaveLength(1)
  })

  it('appends locks positioned beyond where the phase filled up', () => {
    const plan = generatePlan({ ...base, locks: [{ fileId: 't9', phaseId: 'opening', index: 99 }] })
    const opening = plan.tracks.filter((t) => t.phaseId === 'opening')
    expect(opening[opening.length - 1].fileId).toBe('t9')
  })

  it('honours bans everywhere and per phase', () => {
    const first = generatePlan(base)
    const everywhere = first.tracks[0].fileId
    const peakPick = first.tracks.find((t) => t.phaseId === 'peak')!.fileId
    const plan = generatePlan({ ...base, bans: [{ fileId: everywhere }, { fileId: peakPick, phaseId: 'peak' }] })
    expect(plan.tracks.map((t) => t.fileId)).not.toContain(everywhere)
    expect(plan.tracks.filter((t) => t.phaseId === 'peak').map((t) => t.fileId)).not.toContain(peakPick)
  })

  it('regenerates one phase and keeps every other phase as it was', () => {
    const first = generatePlan(base)
    const again = generatePlan({ ...base, seed: 7, onlyPhaseId: 'heart', previous: first })
    const phaseIds = (p: typeof first, id: string) => p.tracks.filter((t) => t.phaseId === id).map((t) => t.fileId)
    for (const id of ['opening', 'build', 'peak', 'landing']) expect(phaseIds(again, id)).toEqual(phaseIds(first, id))
    expect(phaseIds(again, 'heart')).not.toEqual(phaseIds(first, 'heart'))
    const all = again.tracks.map((t) => t.fileId)
    expect(new Set(all).size).toBe(all.length)
  })

  it('only uses tracks without feature data when they carry a matching phase tag', () => {
    const plan = generatePlan(base)
    for (const t of plan.tracks.filter((x) => x.noFeatures)) {
      const f = byId.get(t.fileId)!
      const prefer = arc.phases.find((p) => p.id === t.phaseId)!.preferPhase!
      expect(prefer).toContain(f.breathworkPhase)
    }
  })

  it('reports a phase as thin when the library has little that fits it', () => {
    const calm = library.filter((f) => (f.audioFeatures?.activation_intensity ?? 0) < 0.4)
    const plan = generatePlan({ ...base, pool: calm })
    expect(plan.phases.find((r) => r.phaseId === 'peak')!.thin).toBe(true)
    expect(plan.phases.find((r) => r.phaseId === 'landing')!.thin).toBe(false)
  })

  it('avoids recently played tracks when there are alternatives', () => {
    const first = generatePlan(base)
    const recent = new Map(first.tracks.map((t) => [t.fileId, 1]))
    const plan = generatePlan({ ...base, seed: 43, recentFileIds: recent })
    const repeats = plan.tracks.filter((t) => recent.has(t.fileId)).length
    expect(repeats / plan.tracks.length).toBeLessThan(0.2)
  })

  it('skips tracks too short to use, unless locked', () => {
    const pool = [
      ...library,
      makeFile('blip', { duration: 0, audioFeatures: features({}) }),
      makeFile('interlude', { duration: 60, audioFeatures: features({ activation_intensity: 0.35 }) }),
    ]
    expect(ids({ ...base, pool })).not.toContain('blip')
    expect(ids({ ...base, pool })).not.toContain('interlude')
    expect(ids({ ...base, pool, locks: [{ fileId: 'interlude', phaseId: 'opening', index: 0 }] })[0]).toBe('interlude')
  })

  it('never picks two copies or versions of the same song', () => {
    // Clones of the whole library: each song exists twice, once as a duplicate
    // file sharing its MFB id and once as a "- Remix" sharing its base title.
    const withIds = library.map((f, i) => ({ ...f, mfbTrackId: i, trackTitle: `Song ${i}` }))
    const pool = [
      ...withIds,
      ...withIds.map((f) => ({ ...f, id: `${f.id}-dup`, filePath: `/dup/${f.id}.wav` })),
      ...withIds.map((f) => ({ ...f, id: `${f.id}-rmx`, mfbTrackId: null, trackTitle: `${f.trackTitle} - Remix` })),
    ]
    const songs = generatePlan({ ...base, pool }).tracks.flatMap((t) => songKeys(pool.find((f) => f.id === t.fileId)!))
    expect(new Set(songs).size).toBe(songs.length)
  })

  it('keeps collaborators apart as well as solo artists', () => {
    const pool = library.map((f, i) => ({ ...f, artist: i % 2 ? 'Max Richter' : `Max Richter, Guest ${i}` }))
    const plan = generatePlan({ ...base, pool })
    // Every track credits Max Richter, so spacing has to relax: it still drafts a full set.
    expect(Math.abs(plan.totalSec - base.totalSec)).toBeLessThanOrEqual(120)
  })

  it('drafts a 3h set from a 2,000-track library quickly', () => {
    const big = syntheticLibrary(2000, 3)
    const t0 = performance.now()
    generatePlan({ ...base, pool: big })
    expect(performance.now() - t0).toBeLessThan(1000)
  })
})

describe('recentFileIds', () => {
  it('counts sessions back from the most recent', () => {
    const session = (id: string, startedAt: string, fileIds: string[]): MixSession =>
      ({ id, name: id, startedAt, durationMs: 0, skeleton: {} as MixSession['skeleton'], edits: [],
        played: fileIds.map((fileId) => ({ fileId })) as MixSession['played'] })
    const map = recentFileIds([
      session('old', '2026-01-01', ['a', 'b']),
      session('new', '2026-03-01', ['a']),
      session('mid', '2026-02-01', ['c']),
    ])
    expect(map.get('a')).toBe(1)
    expect(map.get('c')).toBe(2)
    expect(map.get('b')).toBe(3)
    expect(recentFileIds([session('x', '2026-01-01', ['z'])], 0).size).toBe(0)
  })
})
