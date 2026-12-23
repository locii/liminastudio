import { MAX_ZOOM } from '../store/transportStore'

const MAX_PEAKS = 50_000

/**
 * How many waveform peaks to load for a clip: one per pixel at the closest zoom,
 * so zooming never needs another decode. Capped so very long clips stay bounded.
 * Use this everywhere — results are cached on disk by count, so a different
 * number means decoding the file again.
 */
export function peakCount(duration: number): number {
  return Math.min(Math.ceil(duration * MAX_ZOOM), MAX_PEAKS)
}
