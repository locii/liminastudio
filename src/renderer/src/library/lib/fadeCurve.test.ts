import { describe, expect, it } from 'vitest'
import { CATALOGUE_VERSION, readCurve } from './fadeCurve'

describe('readCurve', () => {
  it('resets curves stuck at either end in old catalogues', () => {
    expect([-1, 1].map((v) => readCurve(v, '0.1.0'))).toEqual([0, 0])
    expect(readCurve(-1, undefined)).toBe(0)
  })
  it('keeps other values from old catalogues', () => {
    expect([-0.72, 0, 0.3].map((v) => readCurve(v, '0.1.0'))).toEqual([-0.72, 0, 0.3])
  })
  it('never changes a value once saved in the current version', () => {
    for (const v of [-1, -0.5, 0, 0.5, 1]) expect(readCurve(v, CATALOGUE_VERSION)).toBe(v)
  })
  it('handles the old named curves and bad data', () => {
    expect(readCurve('exponential', '0.1.0')).toBe(-0.8)
    expect(['linear', 'cut', undefined, null, NaN].map((v) => readCurve(v, '0.1.0'))).toEqual([0, 0, 0, 0, 0])
  })
})
