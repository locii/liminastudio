import { describe, expect, it } from 'vitest'
import { inTurn } from './inTurn'

describe('inTurn', () => {
  it('runs one at a time, spaced out, and keeps the order', async () => {
    let running = 0
    let most = 0
    const starts: number[] = []
    const out = await inTurn([1, 2, 3], 30, async (n) => {
      starts.push(performance.now())
      most = Math.max(most, ++running)
      await new Promise((r) => setTimeout(r, 5))
      running--
      return n * 2
    })
    expect(out).toEqual([2, 4, 6])
    expect(most).toBe(1)
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(28)
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(28)
  })
})
