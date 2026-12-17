import { describe, expect, it } from 'vitest'
import { artistNames, baseTitle, continuity, featureFit, featureFloor, freshness, songKeys, matchesPhaseTag, playableSec, scoreCandidate, targetsAt } from './score'
import { features, makeFile } from './testLibrary'
import type { CuratorPhase } from './types'

const phase: CuratorPhase = {
  id: 'p', name: 'P', share: 1,
  start: { activation_intensity: 0.2, tension: 0.5 },
  end: { activation_intensity: 0.8 },
  preferPhase: ['second-hour'],
}

describe('targetsAt', () => {
  it('ramps linearly, holds one-sided metrics, omits untargeted ones', () => {
    expect(targetsAt(phase, 0).activation_intensity).toBeCloseTo(0.2)
    expect(targetsAt(phase, 0.5).activation_intensity).toBeCloseTo(0.5)
    expect(targetsAt(phase, 1).activation_intensity).toBeCloseTo(0.8)
    expect(targetsAt(phase, 1).tension).toBeCloseTo(0.5)
    expect(targetsAt(phase, 0.5)).not.toHaveProperty('spaciousness')
  })
  it('clamps positions outside the phase', () => {
    expect(targetsAt(phase, -1).activation_intensity).toBeCloseTo(0.2)
    expect(targetsAt(phase, 2).activation_intensity).toBeCloseTo(0.8)
  })
})

describe('featureFit', () => {
  it('is the mean closeness over targeted metrics', () => {
    const f = makeFile('a', { audioFeatures: features({ activation_intensity: 0.6, tension: 0.5 }) })
    expect(featureFit(f, { activation_intensity: 0.5, tension: 0.5 })).toBeCloseTo(0.95)
  })
  it('is null without feature data', () => {
    expect(featureFit(makeFile('a'), { activation_intensity: 0.5 })).toBeNull()
  })
})

describe('matchesPhaseTag', () => {
  it('matches the breathworkPhase or the phase label tag', () => {
    expect(matchesPhaseTag(makeFile('a', { breathworkPhase: 'second-hour' }), phase)).toBe(true)
    expect(matchesPhaseTag(makeFile('b', { tags: ['Second Hour'] }), phase)).toBe(true)
    expect(matchesPhaseTag(makeFile('c', { breathworkPhase: 'third-hour' }), phase)).toBe(false)
  })
})

describe('continuity', () => {
  const at = (act: number, tempo = 100) => makeFile(`x${act}${tempo}`, { audioFeatures: features({ activation_intensity: act, tempo }) })
  it('is 1 for small steps and unknown data', () => {
    expect(continuity(at(0.5), at(0.7))).toBe(1)
    expect(continuity(null, at(0.5))).toBe(1)
    expect(continuity(makeFile('n'), at(0.9))).toBe(1)
  })
  it('falls for big activation or tempo jumps', () => {
    expect(continuity(at(0.1), at(0.6))).toBe(0)
    expect(continuity(at(0.5, 90), at(0.5, 112))).toBeCloseTo(1 - 7 / 15)
  })
})

describe('freshness', () => {
  it('is 0 for last session, 1 at four or more sessions ago or never', () => {
    expect(freshness(1)).toBe(0)
    expect(freshness(2)).toBeCloseTo(1 / 3)
    expect(freshness(4)).toBe(1)
    expect(freshness(undefined)).toBe(1)
  })
})

describe('playableSec', () => {
  it('honours clip start and end points', () => {
    expect(playableSec(makeFile('a', { duration: 300, clipStartMs: 10_000, clipEndMs: 250_000 }))).toBe(240)
    expect(playableSec(makeFile('b', { duration: 300 }))).toBe(300)
  })
})

describe('scoreCandidate', () => {
  it('ranks a close, phase-tagged, fresh track above a distant one', () => {
    const ctx = { phase, targets: { activation_intensity: 0.5 }, prev: null, sessionsAgo: undefined, durationFit: 1 }
    const good = scoreCandidate(makeFile('g', { breathworkPhase: 'second-hour', audioFeatures: features({ activation_intensity: 0.5 }) }), ctx)
    const far = scoreCandidate(makeFile('f', { audioFeatures: features({ activation_intensity: 0.0 }) }), ctx)
    expect(good.score).toBeGreaterThan(far.score)
    expect(good.reasons.some((r) => r.includes('Second Hour'))).toBe(true)
  })
  it('marks tracks without data and gives them a neutral fit', () => {
    const s = scoreCandidate(makeFile('n'), { phase, targets: { activation_intensity: 0.5 }, prev: null, sessionsAgo: 1, durationFit: 1 })
    expect(s.noFeatures).toBe(true)
    expect(s.fit).toBe(0.5)
    expect(s.reasons).toContain('played last session')
  })
})

describe('featureFloor', () => {
  it('is the worst closeness over targeted metrics', () => {
    const f = makeFile('a', { audioFeatures: features({ activation_intensity: 0.9, tension: 0.5 }) })
    expect(featureFloor(f, { activation_intensity: 0.5, tension: 0.5 })).toBeCloseTo(0.6)
    expect(featureFloor(makeFile('b'), { tension: 0.5 })).toBeNull()
  })
})

describe('artistNames', () => {
  it('splits collaboration credits', () => {
    expect(artistNames(makeFile('a', { artist: 'Max Richter, Daniel Hope & Konzerthaus feat. Guest' })))
      .toEqual(['max richter', 'daniel hope', 'konzerthaus', 'guest'])
    expect(artistNames(makeFile('b'))).toEqual([])
  })
})

describe('songKeys', () => {
  it('matches duplicates by MFB id and versions by base title', () => {
    expect(baseTitle(makeFile('a', { fileName: '04 Venia.wav' }))).toBe('venia')
    expect(baseTitle(makeFile('b', { trackTitle: 'Fallen - Ben Lukas Boysen Rework' }))).toBe('fallen')
    expect(baseTitle(makeFile('c', { fileName: '08 Fallen (Ben Lukas Boysen Rework).wav' }))).toBe('fallen')
    expect(songKeys(makeFile('d', { mfbTrackId: 1800, trackTitle: 'Venia' }))).toEqual(['mfb:1800', 'title:venia'])
  })
})
