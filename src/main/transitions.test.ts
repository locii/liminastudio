import { describe, expect, it } from 'vitest'
import { TransitionMeter } from './transitions'
import type { Transitions } from './transitions'

const RATE = 44100

/** Measure a track made of [seconds, level] stretches, fed in uneven chunks. */
function measure(parts: [number, number][]): Transitions {
  const meter = new TransitionMeter()
  const samples = Int16Array.from(parts.flatMap(([s, level]) => new Array<number>(Math.round(s * RATE)).fill(level * 32767)))
  for (let i = 0; i < samples.length; i += 10007) meter.push(samples.subarray(i, i + 10007))
  return meter.finish()
}

describe('TransitionMeter', () => {
  it('finds a quiet intro and a silent tail', () => {
    const t = measure([[6, 0.04], [30, 0.5], [4, 0]])
    expect(t.duration).toBeCloseTo(40, 3)
    expect(t.fadeIn).toBeCloseTo(6, 1)
    expect(t.fadeOut).toBeCloseTo(4.5, 1) // the last sounding half second, plus the silence
  })
  it('uses the shortest fades for a track that is loud from end to end', () => {
    expect(measure([[20, 0.5]])).toEqual({ duration: 20, fadeIn: 0.5, fadeOut: 0.5 })
  })
  it('caps long intros and tails', () => {
    expect(measure([[40, 0.03], [40, 0.5], [30, 0]])).toMatchObject({ fadeIn: 30, fadeOut: 20 })
  })
  it('copes with a file shorter than one window', () => {
    expect(measure([[0.2, 0.5]]).duration).toBeCloseTo(0.2, 3)
  })
})
