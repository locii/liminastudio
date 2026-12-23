import { describe, expect, it } from 'vitest'
import type { LibraryFile, MfbAudioFeatures, MfbTrackDetail } from '../types'
import { matchPatch } from './mfbMatch'

const features = { energy: 0.5, intensity: 0.4 } as MfbAudioFeatures
const file = (over: Partial<LibraryFile> = {}): LibraryFile =>
  ({ id: 'f', tags: ['mine'], mfbTags: [], mfbTrackId: null, audioFeatures: null, ...over }) as LibraryFile
const track = (over: Partial<MfbTrackDetail> = {}): MfbTrackDetail => ({
  id: 7, title: 'River', description: null, artists: [{ id: 1, name: 'Anna' }, { id: 2, name: 'Bo' }],
  album: { id: 1, title: 'Waters', image_url: 'art.jpg' },
  tags: { Hour: [{ id: 1, name: 'First Hour', slug: 'first-hour' }], Mood: [{ id: 2, name: 'Calm', slug: { en: 'calm' } }] },
  audio_features: features, streaming: { bandcamp_url: 'https://bandcamp.example/river' }, ...over,
})

describe('matchPatch', () => {
  it('links the track and keeps the user’s own tags', () => {
    expect(matchPatch(file(), track())).toMatchObject({
      mfbTrackId: 7, mfbApplied: true, trackTitle: 'River', artist: 'Anna, Bo', album: 'Waters', albumImageUrl: 'art.jpg',
      tags: ['First Hour', 'Calm', 'mine'], mfbTags: ['First Hour', 'Calm'], breathworkPhase: 'first-hour',
      audioFeatures: features, audioFeaturesEstimated: false, bandcampUrl: 'https://bandcamp.example/river', notes: '',
    })
  })
  it('handles a track with no album', () => {
    expect(matchPatch(file(), track({ album: null }))).toMatchObject({ album: '', albumImageUrl: null })
  })
  it('keeps features while the track is being analysed, unless they came from another match', () => {
    const pending = track({ audio_features: { energy: null, intensity: null } as unknown as MfbAudioFeatures })
    const has = { audioFeatures: features }
    expect(matchPatch(file(has), pending)).not.toHaveProperty('audioFeatures')
    expect(matchPatch(file({ ...has, mfbTrackId: 7 }), pending)).not.toHaveProperty('audioFeatures')
    expect(matchPatch(file({ ...has, mfbTrackId: 3, audioFeaturesEstimated: true }), pending)).not.toHaveProperty('audioFeatures')
    expect(matchPatch(file({ ...has, mfbTrackId: 3 }), pending)).toMatchObject({ audioFeatures: null })
  })
  it('ignores an Hour tag that isn’t a known phase', () => {
    expect(matchPatch(file(), track({ tags: { Hour: [{ id: 1, name: 'X', slug: 'x' }] } }))).not.toHaveProperty('breathworkPhase')
  })
})
