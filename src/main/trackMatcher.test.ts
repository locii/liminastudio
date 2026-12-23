import { describe, expect, it } from 'vitest'
import { bestMatch, rankMatches } from './trackMatcher'
import type { CatalogueTrack, MatchEntry } from './trackMatcher'

const catalogue: CatalogueTrack[] = [
  { id: 1, title: 'River Dance', artist: 'Anna Bell', album: 'Waters' },
  { id: 2, title: 'River Dance', artist: 'Carl Drum', album: 'Earth' },
  { id: 3, title: 'Night Sky', artist: 'Anna Bell', album: 'Waters' },
]
const entry = (filename: string, over: Partial<MatchEntry> = {}): MatchEntry =>
  ({ id: 'f', filename, artist: '', folder_artist: '', folder_album: '', ...over })

describe('track matching', () => {
  it('uses the artist to choose between tracks with the same title', () => {
    expect(bestMatch(entry('03 River Dance.mp3', { artist: 'Carl Drum' }), catalogue)).toMatchObject({ track: { id: 2 }, score: 0.9 })
    expect(bestMatch(entry('Carl Drum - River Dance.mp3'), catalogue).track?.id).toBe(2)
  })
  it('keeps catalogue order on a tie', () => {
    expect(bestMatch(entry('River Dance.mp3'), catalogue).track?.id).toBe(1)
  })
  it('keeps a wrong artist below the automatic threshold but still offers it by hand', () => {
    const e = entry('Night Sky.mp3', { artist: 'Someone Else' })
    expect(bestMatch(e, catalogue).score).toBeLessThan(0.25)
    expect(rankMatches(e, catalogue).map((r) => r.id)).toEqual([3])
  })
  it('ignores generic folder names', () => {
    expect(bestMatch(entry('Night Sky.mp3', { folder_artist: 'Breathwork 2024' }), catalogue).score).toBeCloseTo(0.7)
  })
  it('matches nothing when no title word is shared', () => {
    expect(bestMatch(entry('Unrelated.mp3', { artist: 'Anna Bell' }), catalogue)).toEqual({ track: null, score: 0 })
  })
})
