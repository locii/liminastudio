import { fadeExponent, sortPoints } from '../shared/mixGain'
import type { GainPoint } from '../shared/mixGain'

/** The parts of a clip that shape its sound in an export. */
export interface FilterClip {
  startTime: number
  duration: number
  trimStart: number
  trimEnd: number
  fadeIn: number
  fadeOut: number
  fadeInCurve: number
  fadeOutCurve: number
  crossfadeIn: number
  crossfadeOut: number
  volume: number
  automation: GainPoint[]
}

/** Label of the finished mix in the graph built by `buildMixFilter`. */
export const MIX_OUTPUT = 'out'

/** Build the filter graph that mixes `clips` (input N = clips[N]). */
export function buildMixFilter(clips: { clip: FilterClip; trackVolume: number; mono: boolean }[]): string {
  const parts = clips.map(({ clip, trackVolume, mono }, i) =>
    `[${i}:a]atrim=start=${clip.trimStart}:end=${clip.duration - clip.trimEnd},` +
    'asetpts=PTS-STARTPTS,' +
    // Copy mono to both sides at full level, as playback does; ffmpeg's own
    // conversion would make it 3 dB quieter.
    `${mono ? 'pan=stereo|c0=c0|c1=c0' : 'aformat=channel_layouts=stereo'},` +
    `adelay=${Math.round(clip.startTime * 1000)}:all=1,` +
    `${volumeFilter(clip, trackVolume)},apad[a${i}]`
  )
  // Nothing turns the mix down first, so overlapping loud clips can exceed full
  // scale; the limiter holds peaks at about -1 dBFS.
  const limiter = `alimiter=limit=0.891:level=0:attack=1:release=50[${MIX_OUTPUT}]`
  if (clips.length === 1) {
    parts.push(`[a0]${limiter}`)
  } else {
    parts.push(`${clips.map((_, i) => `[a${i}]`).join('')}amix=inputs=${clips.length}:normalize=0[mixed]`)
    parts.push(`[mixed]${limiter}`)
  }
  return parts.join(';')
}

/** ffmpeg volume filter matching playback: base gain × automation × fades (see
 *  shared/mixGain.ts). Single-quoted so ffmpeg leaves the commas inside alone. */
export function volumeFilter(clip: FilterClip, trackVolume: number): string {
  const vol = (trackVolume * clip.volume).toFixed(4)
  const fadeIn = Math.max(clip.fadeIn, clip.crossfadeIn)
  const fadeOut = Math.max(clip.fadeOut, clip.crossfadeOut)
  const fade = fadeExpr(clip, fadeIn, fadeOut)
  const automation = clip.automation.length > 0 ? automationExpr(clip.automation, clip.startTime) : null
  const factors = [vol, automation, fade].filter((f): f is string => f !== null)
  return factors.length === 1 ? `volume=${vol}` : `volume='${factors.join('*')}':eval=frame`
}

function fadeExpr(clip: FilterClip, fadeIn: number, fadeOut: number): string | null {
  if (fadeIn <= 0 && fadeOut <= 0) return null
  const start = clip.startTime
  const end = start + clip.duration - clip.trimStart - clip.trimEnd
  let expr = '1'
  if (fadeOut > 0) {
    const from = (end - fadeOut).toFixed(3)
    expr = `if(gt(t,${from}),pow(max(0,1-(t-${from})/${fadeOut.toFixed(3)}),${fadeExponent(clip.fadeOutCurve).toFixed(4)}),${expr})`
  }
  if (fadeIn > 0) {
    expr = `if(lt(t,${(start + fadeIn).toFixed(3)}),pow((t-${start.toFixed(3)})/${fadeIn.toFixed(3)},${fadeExponent(clip.fadeInCurve).toFixed(4)}),${expr})`
  }
  return `if(lt(t,${start.toFixed(3)}),0,${expr})`
}

function automationExpr(points: GainPoint[], clipStart: number): string {
  const sorted = sortPoints(points)
  const time = (p: GainPoint): string => (clipStart + p.time).toFixed(3)

  // Pieces of the line, each valid until the next one's `from`.
  const pieces: { from: string; expr: string }[] = [{ from: '', expr: sorted[0].value.toFixed(4) }]
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]
    const b = sorted[i]
    const span = Number(time(b)) - Number(time(a))
    if (span <= 0) continue // a jump: the next piece starts at the new value
    const slope = ((b.value - a.value) / span).toFixed(6)
    pieces.push({ from: time(a), expr: `(${a.value.toFixed(4)}+(t-${time(a)})*(${slope}))` })
  }
  const last = sorted[sorted.length - 1]
  pieces.push({ from: time(last), expr: last.value.toFixed(4) })

  // A balanced tree of ifs: ffmpeg refuses expressions nested about 100 deep,
  // and imported Audition sessions can have hundreds of points.
  const tree = (lo: number, hi: number): string => {
    if (lo === hi) return pieces[lo].expr
    const mid = Math.ceil((lo + hi) / 2)
    return `if(lt(t,${pieces[mid].from}),${tree(lo, mid - 1)},${tree(mid, hi)})`
  }
  return tree(0, pieces.length - 1)
}
