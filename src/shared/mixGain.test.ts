import { describe, expect, it } from 'vitest'
import { audibleTracks, automationGain, fadeInGain, fadeOutGain } from './mixGain'

describe('fades', () => {
  it('fades out as a mirror image of the fade in', () => {
    for (const curve of [-1, -0.4, 0, 0.5, 1]) {
      for (const t of [0, 0.25, 0.5, 0.9, 1]) {
        expect(fadeOutGain(t, curve)).toBeCloseTo(fadeInGain(1 - t, curve), 10)
      }
    }
  })
})

describe('automationGain', () => {
  const points = [{ time: 6, value: 0.5 }, { time: 2, value: 1.5 }]
  it('interpolates between points and holds flat outside them', () => {
    expect([0, 2, 4, 6, 9].map((t) => automationGain(points, t))).toEqual([1.5, 1.5, 1, 0.5, 0.5])
  })
  it('is 1 with no points', () => expect(automationGain([], 3)).toBe(1))
})

describe('audibleTracks', () => {
  const track = (id: string, muted: boolean, solo: boolean): { id: string; muted: boolean; solo: boolean } => ({ id, muted, solo })
  it('plays only soloed tracks', () => {
    expect(audibleTracks([track('a', false, true), track('b', false, false)]).map((t) => t.id)).toEqual(['a'])
  })
  it('ignores solo on a muted track', () => {
    expect(audibleTracks([track('a', true, true), track('b', false, false)]).map((t) => t.id)).toEqual(['b'])
  })
})
