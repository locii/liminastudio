import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hasUnsavedWork, parseAutosave, parseSession, serializeAutosave, serializeSession } from './sessionFile'
import { useSessionStore } from '../store/sessionStore'

const store = useSessionStore.getState

function buildMix(): string {
  store().newSession()
  const { clip } = store().addTrackWithClip({ name: 'A', filePath: '/music/a.wav', duration: 60 })
  store().updateClip(clip.id, { automation: [{ id: 'p', time: 1, value: 0.5 }] })
  store().addSegment({ id: 's', name: 'Hour 1', startTime: 0, endTime: 60, color: '#fff' })
  store().setSessionLabel('Evening set')
  store().setSegmentLaneHeight(50)
  store().setTrackHeight(clip.trackId, 90)
  store().setLaneHeight(clip.trackId, 70)
  return clip.id
}

beforeEach(() => { buildMix() })

describe('session files', () => {
  it('round-trips everything that is saved', () => {
    const json = serializeSession(store())
    store().newSession()
    store().loadSnapshot(parseSession(json))
    expect(serializeSession(store())).toBe(json)
    expect(store().segments).toHaveLength(1)
    expect(store().sessionLabel).toBe('Evening set')
    expect(store().clips[0].automation).toHaveLength(1)
  })

  it('opens older files that only hold tracks and clips', () => {
    store().loadSnapshot(parseSession('{"tracks":[],"clips":[]}'))
    expect(store().segments).toEqual([])
    expect(store().segmentLaneHeight).toBe(36)
  })

  it('rejects files that are not sessions', () => {
    for (const bad of ['', 'null', '[]', '{"tracks":[]}']) expect(() => parseSession(bad)).toThrow(/Limina session/)
  })

  it('remembers which project an autosave belongs to, without saving that in the project', () => {
    store().setCurrentFile('/mixes/x.limina')
    const { session, sourceFilePath } = parseAutosave(serializeAutosave(store()))
    expect(sourceFilePath).toBe('/mixes/x.limina')
    expect(session.segments).toHaveLength(1)
    expect(serializeSession(store())).not.toContain('sourceFilePath')
  })

  it('reads autosaves written by older versions', () => {
    expect(parseAutosave('{"tracks":[],"clips":[]}').sourceFilePath).toBeNull()
  })
})

describe('session store', () => {
  it('forgets the previous file when a new mix is loaded over it', () => {
    store().setCurrentFile('/mixes/old.limina')
    store().loadSnapshot({ tracks: [], clips: [] })
    expect(store().currentFilePath).toBeNull()
    store().loadSnapshot({ tracks: [], clips: [] }, { filePath: '/mixes/new.limina', dirty: true })
    expect(store().currentFilePath).toBe('/mixes/new.limina')
    expect(store().isDirty).toBe(true)
  })

  it('relinks collected files without losing sections, undo or waveforms', () => {
    const { id } = store().clips[0]
    store().setWaveform('/music/a.wav', { peaks: [1], loading: false })
    const undoSteps = store().past.length
    store().relinkClips(new Map([[id, '/project/files/a.wav']]))
    expect(store().clips[0].filePath).toBe('/project/files/a.wav')
    expect(store().waveforms['/project/files/a.wav'].peaks).toEqual([1])
    expect(store().segments).toHaveLength(1)
    expect(store().past).toHaveLength(undoSteps)
  })

  it('does not treat a plain click or loaded metadata as an edit', () => {
    store().markClean()
    const { tracks, clips, past } = store()
    store().pushHistorySnapshot({ tracks, clips })
    store().annotateClip(clips[0].id, { mfbArtist: 'Someone' })
    expect(store().isDirty).toBe(false)
    expect(store().past).toBe(past)
  })

  it('only counts real work as unsaved', () => {
    expect(hasUnsavedWork(store())).toBe(true)
    store().markClean()
    expect(hasUnsavedWork(store())).toBe(false)
    store().newSession()
    store().setTrackHeight('t', 80)
    expect(hasUnsavedWork(store())).toBe(false)
  })
})

describe('replacing a mix', () => {
  const api = {
    checkFilesExist: vi.fn(async () => [] as string[]),
    saveProject: vi.fn(async (): Promise<string | null> => null),
    saveSessionAs: vi.fn(async () => {}),
    clearAutosave: vi.fn(async () => {}),
    confirm: vi.fn(async () => false),
  }
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('window', { electronAPI: api })
  })

  async function guard(): Promise<typeof import('../../openGuard')> {
    vi.stubGlobal('Audio', class {})
    return import('../../openGuard')
  }

  it('keeps the mix when saving is cancelled', async () => {
    const { requestReplaceMix, saveThenOpen } = await guard()
    const open = vi.fn()
    requestReplaceMix(open)
    await saveThenOpen()
    expect(open).not.toHaveBeenCalled()
    expect(store().clips).toHaveLength(1)
  })

  it('keeps the mix when saving fails', async () => {
    const { requestReplaceMix, saveThenOpen } = await guard()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    store().setCurrentFile('/mixes/x.limina')
    api.saveSessionAs.mockRejectedValueOnce(new Error('disk full'))
    const open = vi.fn()
    requestReplaceMix(open)
    await saveThenOpen()
    expect(open).not.toHaveBeenCalled()
    expect(store().isDirty).toBe(true)
  })

  it('saves to the open file, then continues', async () => {
    const { requestReplaceMix, saveThenOpen } = await guard()
    store().setCurrentFile('/mixes/x.limina')
    const open = vi.fn()
    requestReplaceMix(open)
    expect(open).not.toHaveBeenCalled()
    await saveThenOpen()
    expect(api.saveSessionAs).toHaveBeenCalledWith(expect.stringContaining('Hour 1'), '/mixes/x.limina')
    expect(api.saveProject).not.toHaveBeenCalled()
    expect(open).toHaveBeenCalledOnce()
  })

  it('does not ask when nothing would be lost', async () => {
    const { requestReplaceMix } = await guard()
    store().markClean()
    const open = vi.fn()
    requestReplaceMix(open)
    expect(open).toHaveBeenCalledOnce()
  })
})
