import type { LibraryFile, MfbTrackDetail } from '../types'
import { hasRealFeatures, hourPhase, mfbTagNames, reconcileTags } from './mfbTags'

/** Artist names as shown in the app. */
export function artistNames(artists: { name: string }[] | null | undefined): string {
  return (artists ?? []).map((a) => a.name).join(', ')
}

/**
 * The changes that link a file to a Music for Breathwork track. Every way of
 * matching (suggested, picked by hand, imported, re-fetched) uses this.
 *
 * Tags the user added are kept. So are audio features while the track is still
 * being analysed upstream, unless they came from a different match.
 */
export function matchPatch(file: LibraryFile, track: MfbTrackDetail): Partial<LibraryFile> {
  const features = track.audio_features
  const keepFeatures = file.audioFeaturesEstimated || file.mfbTrackId == null || file.mfbTrackId === track.id
  const phase = hourPhase(track.tags)
  return {
    trackTitle: track.title,
    artist: artistNames(track.artists),
    album: track.album?.title ?? '',
    albumImageUrl: track.album?.image_url || null,
    ...reconcileTags(file.tags, file.mfbTags, mfbTagNames(track.tags)),
    notes: track.description ?? '',
    mfbTrackId: track.id,
    mfbApplied: true,
    appliedPathGuess: true,
    ...(hasRealFeatures(features)
      ? { audioFeatures: features, audioFeaturesEstimated: false }
      : keepFeatures ? {} : { audioFeatures: null, audioFeaturesEstimated: false }),
    bandcampUrl: track.streaming?.bandcamp_url ?? null,
    // The API has no links to these shops, so any here belong to another match.
    beatportUrl: null,
    appleMusicUrl: null,
    ...(phase ? { breathworkPhase: phase } : {}),
  }
}
