import { spawnSync } from 'child_process'
import ffmpegPath from 'ffmpeg-static'
import { describe, expect, it } from 'vitest'
import { automationGain, fadeInGain, fadeOutGain } from '../shared/mixGain'
import { buildMixFilter, MIX_OUTPUT } from './exportFilter'
import type { FilterClip } from './exportFilter'

const RATE = 8000
const LEVEL = 0.25 // constant input level, so output / LEVEL is the gain

const clip = (over: Partial<FilterClip> = {}): FilterClip => ({
  startTime: 0, duration: 8, trimStart: 0, trimEnd: 0, fadeIn: 0, fadeOut: 0,
  fadeInCurve: 0, fadeOutCurve: 0, crossfadeIn: 0, crossfadeOut: 0, volume: 1, automation: [], ...over,
})

/** Render clips of constant level through real ffmpeg; returns gain at a time. */
function render(clips: FilterClip[], seconds: number, layout = (_i: number): string => 'stereo'): (t: number) => number {
  const inputs = clips.flatMap((c, i) => {
    const expr = layout(i) === 'mono' ? `${LEVEL}` : `${LEVEL}|${LEVEL}`
    return ['-f', 'lavfi', '-i', `aevalsrc=${expr}:s=${RATE}:d=${c.duration}:n=256`]
  })
  const res = spawnSync(ffmpegPath as unknown as string, [
    ...inputs, '-filter_complex', buildMixFilter(clips.map((c, i) => ({ clip: c, trackVolume: 1, mono: layout(i) === 'mono' }))),
    '-map', `[${MIX_OUTPUT}]`, '-t', String(seconds), '-ar', String(RATE), '-ac', '2', '-f', 'f32le', '-',
  ], { maxBuffer: 1 << 28 })
  if (res.status !== 0) throw new Error(res.stderr.toString().slice(-1500))
  const left = (t: number): number => res.stdout.readFloatLE(Math.floor(t * RATE) * 8)
  return (t) => left(t) / LEVEL
}

/** What playback does (see AudioEngine.scheduleClip). */
function expected(c: FilterClip, t: number): number {
  const at = t - c.startTime
  const length = c.duration - c.trimStart - c.trimEnd
  if (at < 0 || at > length) return 0
  const fadeIn = Math.max(c.fadeIn, c.crossfadeIn)
  const fadeOut = Math.max(c.fadeOut, c.crossfadeOut)
  const fade = at < fadeIn ? fadeInGain(at / fadeIn, c.fadeInCurve)
    : at > length - fadeOut ? fadeOutGain((at - (length - fadeOut)) / fadeOut, c.fadeOutCurve) : 1
  return c.volume * automationGain(c.automation, at) * fade
}

function expectMatch(clips: FilterClip[], seconds: number): void {
  const gain = render(clips, seconds)
  for (let t = 0.1; t < seconds - 0.05; t += 0.23) {
    const want = clips.reduce((sum, c) => sum + expected(c, t), 0)
    expect(Math.abs(gain(t) - want), `at ${t.toFixed(2)}s`).toBeLessThan(0.05)
  }
}

describe('export matches playback', () => {
  it('for fades, trims and clip volume', () => {
    expectMatch([clip({ startTime: 1, trimStart: 1, trimEnd: 1, fadeIn: 2, fadeOut: 2, fadeInCurve: -0.7, fadeOutCurve: 0.5, volume: 0.8 })], 7)
  })
  it('for volume automation, including above 100%, combined with fades', () => {
    expectMatch([clip({
      startTime: 0.5, fadeIn: 1, fadeOut: 1.5,
      automation: [{ time: 5, value: 0.4 }, { time: 1, value: 1 }, { time: 3, value: 1.8 }],
    })], 8.5)
  })
  it('for a crossfade between two clips', () => {
    expectMatch([
      clip({ duration: 5, crossfadeOut: 2, fadeOutCurve: 0.5 }),
      clip({ startTime: 3, duration: 5, crossfadeIn: 2, fadeInCurve: 0.5 }),
    ], 8)
  })
  it('for hundreds of automation points', () => {
    const automation = Array.from({ length: 600 }, (_, i) => ({ time: i / 80, value: 1 + 0.5 * Math.sin(i / 60) }))
    expectMatch([clip({ automation })], 8)
  })
  it('for a jump between two points at the same time', () => {
    const gain = render([clip({ automation: [{ time: 4, value: 1 }, { time: 4, value: 0.3 }] })], 8)
    expect(gain(2)).toBeCloseTo(1, 2)
    expect(gain(6)).toBeCloseTo(0.3, 2)
  })
  it('for a mono file mixed with a stereo one', () => {
    const gain = render([clip({ duration: 3 }), clip({ startTime: 4, duration: 3 })], 7, (i) => (i === 0 ? 'mono' : 'stereo'))
    expect(gain(1.5)).toBeCloseTo(1, 1)
    expect(gain(5.5)).toBeCloseTo(1, 1)
  })
})
