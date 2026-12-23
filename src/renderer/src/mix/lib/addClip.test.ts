import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLibraryStore } from '../../library/store/libraryStore'
import type { LibraryFile } from '../../library/types'
import { useSessionStore } from '../store/sessionStore'
import { addFileToTrack } from './addClip'
import { findLibraryFile } from './clipMetadata'

const libFile = (filePath: string, mfbTrackId: number | null = null): LibraryFile =>
  ({ id: filePath, filePath, fileName: filePath.split('/').pop(), mfbTrackId, trackTitle: 'River', artist: 'Anna', tags: ['Calm'], breathworkPhase: null }) as unknown as LibraryFile

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 5))
const session = useSessionStore.getState

beforeEach(() => {
  vi.stubGlobal('window', { electronAPI: {
    getAudioMetadata: async (p: string) => (p.includes('bad') ? null : { duration: 60 }),
    getWaveformPeaks: async () => [-0.5, 0.5],
    getLoudness: async () => ({ integratedLufs: -22, truePeakDb: -10 }), // 6 dB below target: gain ~2
  } })
  useLibraryStore.setState({ files: [libFile('/music/River.mp3', 7)], catalogueLoaded: true })
  session().newSession()
})
afterEach(() => { vi.unstubAllGlobals() })

describe('adding a clip', () => {
  it('fills in waveform, loudness and track details, as one undo step', async () => {
    const trackId = session().tracks[0].id
    await addFileToTrack({ filePath: '/music/River.mp3', trackId, startTime: 5 })
    await settle()
    expect(session().clips[0]).toMatchObject({ fileName: 'River', startTime: 5, duration: 60, mfbTrackId: 7, mfbArtist: 'Anna' })
    expect(session().clips[0].volume).toBeCloseTo(1.995, 2)
    expect(session().waveforms['/music/River.mp3']).toMatchObject({ peaks: [-0.5, 0.5], loading: false })
    session().undo()
    expect(session().clips).toEqual([])
    session().redo()
    expect(session().clips[0].volume).toBeCloseTo(1.995, 2)
  })
  it('keeps the loudness when a quick edit made before it arrived is undone', async () => {
    const clip = await addFileToTrack({ filePath: '/music/River.mp3', trackId: session().tracks[0].id })
    session().updateClip(clip!.id, { startTime: 20 })
    await settle()
    session().undo()
    expect(session().clips[0].startTime).not.toBe(20)
    expect(session().clips[0].volume).toBeCloseTo(1.995, 2)
  })
  it('adds nothing for a file that can’t be read', async () => {
    expect(await addFileToTrack({ filePath: '/bad.mp3', trackId: session().tracks[0].id })).toBeNull()
    expect(session().clips).toEqual([])
  })
})

describe('findLibraryFile', () => {
  const files = ['/a/River.mp3', '/a/Anna’s Song.flac', '/b/River.wav'].map((p) => libFile(p))
  it('prefers the same path, then the same name, then a name with a suffix', () => {
    expect(findLibraryFile('/b/River.wav', files)?.filePath).toBe('/b/River.wav')
    expect(findLibraryFile("/x/Anna's  song.wav", files)?.filePath).toBe('/a/Anna’s Song.flac')
    expect(findLibraryFile('C:\\x\\River 48000 1.wav', files)?.filePath).toBe('/a/River.mp3')
    expect(findLibraryFile('/x/Rivers.wav', files)).toBeUndefined()
  })
})
