import { describe, expect, it } from 'vitest'
import { formatClock, formatDuration, formatFileSize, formatMinutes, formatTenths } from './format'

describe('format', () => {
  it('shows a playback position', () => {
    expect([0, 9.9, 60, 4509, -1, NaN, Infinity].map(formatClock))
      .toEqual(['0:00', '0:09', '1:00', '75:09', '0:00', '0:00', '0:00'])
  })
  it('shows a length, with hours when needed and a dash when unknown', () => {
    expect([0, null, undefined, NaN, 187.9, 119.7, 3727].map(formatDuration))
      .toEqual(['—', '—', '—', '—', '3:07', '1:59', '1:02:07'])
  })
  it('never shows 60 seconds or ten tenths', () => {
    expect([7.34, 59.96, 3599.99, 0].map(formatTenths)).toEqual(['0:07.3', '1:00.0', '1:00:00.0', '0:00.0'])
  })
  it('shows a session length', () => {
    expect([42 * 60_000, 59.6 * 60_000, 125 * 60_000].map(formatMinutes)).toEqual(['42m', '1h 0m', '2h 5m'])
  })
  it('shows a file size', () => {
    expect([0, 900, 4_400, 12_340_000, 2.5e9].map(formatFileSize)).toEqual(['0 B', '900 B', '4 KB', '12.3 MB', '2.5 GB'])
  })
})
