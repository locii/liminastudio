import type { BreathworkPhase, LibraryFile, MfbAudioFeatures } from '../../types'
import { seededRandom } from './generate'

/** A LibraryFile with neutral defaults, for curator tests. */
export function makeFile(id: string, over: Partial<LibraryFile> = {}): LibraryFile {
  return {
    id, filePath: `/music/${id}.mp3`, fileName: `${id}.mp3`, artist: '', album: '',
    artistPathGuess: '', albumPathGuess: '', appliedPathGuess: false, folderPath: '/music',
    duration: 300, sampleRate: 44100, channels: 2, format: 'mp3', fileSize: 1, tags: [],
    rating: 0, notes: '', breathworkPhase: null, dateAdded: '2026-01-01T00:00:00Z', peaks: [],
    trackTitle: '', mfbTrackId: null, mfbIndexed: false, mfbApplied: false, mfbMatchRejected: false,
    audioFeatures: null, audioFeaturesEstimated: false, featuresAnalyzed: false, albumImageUrl: null,
    bandcampUrl: null, beatportUrl: null, appleMusicUrl: null, introEndMs: null, outroStartMs: null,
    fadeInCurve: 0.5, fadeOutCurve: 0.5, clipStartMs: null, clipEndMs: null, cuesAnalyzed: false,
    ...over,
  }
}

export function features(over: Partial<MfbAudioFeatures>): MfbAudioFeatures {
  return {
    intensity: 0.5, activation_intensity: 0.5, affective_intensity: 0.5, tempo: 100, tempo_label: '',
    energy: 0.5, energy_label: '', valence: 0.5, valence_label: '', danceability: 0.5,
    danceability_label: '', spaciousness: 0.5, tension: 0.5, ...over,
  }
}

const PHASES: BreathworkPhase[] = ['call-to-adventure', 'first-hour', 'breakthrough', 'second-hour', 'third-hour']

/** A varied synthetic library: features spread across 0–1, 3–9 minute tracks,
 *  ~120 artists, a third phase-tagged and a fifth with no feature data. */
export function syntheticLibrary(n: number, seed = 1): LibraryFile[] {
  const r = seededRandom(seed)
  return Array.from({ length: n }, (_, i) => {
    const act = r()
    const noData = r() < 0.2
    return makeFile(`t${i}`, {
      artist: `Artist ${Math.floor(r() * 120)}`,
      duration: 180 + r() * 360,
      rating: Math.floor(r() * 6),
      breathworkPhase: r() < 0.33 ? PHASES[Math.floor(r() * PHASES.length)] : null,
      audioFeatures: noData ? null : features({
        activation_intensity: act,
        affective_intensity: r(),
        tension: Math.min(1, Math.max(0, act + (r() - 0.5) * 0.4)),
        spaciousness: Math.min(1, Math.max(0, 1 - act + (r() - 0.5) * 0.4)),
        tempo: 60 + act * 80 + (r() - 0.5) * 20,
      }),
    })
  })
}
