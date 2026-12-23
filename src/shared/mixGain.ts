/**
 * The one definition of how loud a clip is at any moment. Playback (Mix and
 * Auto-Mix), the fade drawings and the ffmpeg export all use this, so what you
 * see and hear is what gets exported.
 */

export interface GainPoint {
  time: number  // seconds from the clip's visible start
  value: number // gain multiplier (0–2)
}

/** Fade curve range: -1 (slow) → 0 (linear) → 1 (fast). gain = t ^ (4 ^ -curve). */
export function fadeExponent(curve: number): number {
  return Math.pow(4, -curve)
}

const clamp01 = (t: number): number => Math.max(0, Math.min(1, t))

/** Gain `t` (0–1) of the way through a fade-in. */
export function fadeInGain(t: number, curve: number): number {
  return Math.pow(clamp01(t), fadeExponent(curve))
}

/** Gain `t` (0–1) of the way through a fade-out: a mirrored fade-in. */
export function fadeOutGain(t: number, curve: number): number {
  return Math.pow(1 - clamp01(t), fadeExponent(curve))
}

export function sortPoints<P extends GainPoint>(points: readonly P[]): P[] {
  return [...points].sort((a, b) => a.time - b.time)
}

/** Volume automation at `time`: straight lines between points, held flat outside them. */
export function automationGain(points: readonly GainPoint[], time: number): number {
  if (points.length === 0) return 1
  const sorted = sortPoints(points)
  if (time <= sorted[0].time) return sorted[0].value
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]
    const b = sorted[i]
    if (time < b.time) return a.value + ((time - a.time) / (b.time - a.time)) * (b.value - a.value)
  }
  return sorted[sorted.length - 1].value
}

/** Tracks that make sound. A track that is both muted and soloed counts as muted,
 *  so it doesn't silence the others. */
export function audibleTracks<T extends { muted: boolean; solo: boolean }>(tracks: readonly T[]): T[] {
  const unmuted = tracks.filter((t) => !t.muted)
  const soloed = unmuted.filter((t) => t.solo)
  return soloed.length > 0 ? soloed : unmuted
}
