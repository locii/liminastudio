import { decodeMono } from './ffmpeg'

/** Length and natural fade points of a track, for placing it in a mix. */
export interface Transitions {
  duration: number // seconds, 0 if the file couldn't be decoded
  fadeIn: number   // seconds until the main content starts
  fadeOut: number  // seconds from the end of the sound to the end of the file
}

const RATE = 44100
const BLOCK_S = 0.05
const BLOCK = RATE * BLOCK_S
const WINDOW = 10 // blocks (0.5 s): loudness is judged over this long

const SILENCE = 0.025        // ~-32 dBFS: below = silence tail
const CONTENT_RATIO = 0.25   // main content starts at 25% of the track's peak loudness
const MAX_FADE_OUT_S = 20
const MAX_FADE_IN_S = 30
const MIN_FADE_S = 0.5

/** Collects 16-bit mono samples as they decode, keeping only one number per 50 ms. */
export class TransitionMeter {
  private energy: number[] = []
  private sum = 0
  private count = 0
  private total = 0

  push(samples: Int16Array): void {
    this.total += samples.length
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i] / 32768
      this.sum += v * v
      if (++this.count === BLOCK) this.endBlock()
    }
  }

  private endBlock(): void {
    this.energy.push(this.sum / this.count)
    this.sum = 0
    this.count = 0
  }

  finish(): Transitions {
    if (this.count > 0) this.endBlock()
    const blocks = this.energy
    const n = blocks.length
    const duration = this.total / RATE

    const rms = (start: number): number => {
      const window = blocks.slice(start, start + WINDOW)
      return Math.sqrt(window.reduce((a, b) => a + b, 0) / Math.max(1, window.length))
    }

    // Loudest part of the body (skip the first and last 5% to avoid artifacts).
    let peak = 0
    for (let b = Math.floor(n * 0.05); b < Math.floor(n * 0.95); b += WINDOW) peak = Math.max(peak, rms(b))
    const content = Math.max(peak * CONTENT_RATIO, SILENCE)

    // Back from the end: the last window that isn't silence.
    let fadeOut = MAX_FADE_OUT_S
    for (let b = n - WINDOW; b >= Math.max(0, n - MAX_FADE_OUT_S / BLOCK_S); b -= WINDOW) {
      if (rms(b) > SILENCE) { fadeOut = duration - b * BLOCK_S; break }
    }

    // Forward from the start: the first window as loud as the main content.
    let fadeIn = MAX_FADE_IN_S
    for (let b = 0; b < Math.min(n, MAX_FADE_IN_S / BLOCK_S); b += WINDOW) {
      if (rms(b) >= content) { fadeIn = Math.max(MIN_FADE_S, b * BLOCK_S); break }
    }
    return { duration, fadeIn, fadeOut }
  }
}

/** Decode a file once (streaming, so memory stays flat) and measure it. */
export async function analyzeTransitions(filePath: string): Promise<Transitions> {
  const meter = new TransitionMeter()
  await decodeMono(filePath, RATE, (samples) => meter.push(samples)).catch(() => {})
  const measured = meter.finish()
  return measured.duration > 0 ? measured : { duration: 0, fadeIn: 3, fadeOut: 8 }
}
