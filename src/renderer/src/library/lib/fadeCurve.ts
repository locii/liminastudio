/** Bump when the meaning of a saved field changes; see `readCurve`. */
export const CATALOGUE_VERSION = '0.2.0'

const DEFAULT_CURVE = 0

/**
 * Read a saved fade curve (-1 slow → 0 default → 1 fast).
 *
 * Catalogues up to 0.1.0 were converted from an older 0–1 scale on every load
 * rather than once, which walked the default 0 to 1 and then to -1, where it
 * stuck. Both ends of the range in those files are therefore treated as damage
 * and reset; anything in between is kept.
 */
export function readCurve(v: unknown, version: string | undefined): number {
  if (v === 'exponential') return -0.8
  if (typeof v !== 'number' || !Number.isFinite(v)) return DEFAULT_CURVE
  if ((version === undefined || version === '0.1.0') && Math.abs(v) >= 1) return DEFAULT_CURVE
  return Math.max(-1, Math.min(1, v))
}
