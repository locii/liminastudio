import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import type { LibraryFile } from '../types'

vi.mock('./cueScan', () => ({ runCueScan: vi.fn() }))
vi.mock('./featureScan', () => ({ runFeatureScan: vi.fn() }))
vi.mock('./mfbSync', () => ({ runMfbRefresh: vi.fn() }))

const user = { id: 7, name: 'A', email: 'a@example.test' }
const file = (id: string): LibraryFile => ({
  id, fileName: `${id}.mp3`, filePath: `/${id}.mp3`, artist: '', tags: [], peaks: [],
  mfbTrackId: null, mfbIndexed: false, mfbMatchRejected: false, mfbApplied: false,
} as unknown as LibraryFile)

type Match = (entries: { id: string }[]) => Promise<{ id: string; track: unknown; confidence: number }[]>
const match = vi.fn<Match>()
const clear = vi.fn(async () => {})

async function setup(files: LibraryFile[]) {
  vi.resetModules()
  const { useLibraryStore } = await import('../store/libraryStore')
  const jobs = await import('./libraryJobs')
  useLibraryStore.setState({ files, userAccount: user, catalogueLoaded: true })
  return { store: useLibraryStore, ...jobs }
}

beforeEach(() => {
  vi.useFakeTimers()
  match.mockReset().mockImplementation(async (es) => es.map((e) => ({ id: e.id, track: e.id === 'hit' ? { id: 1, title: 'Hit' } : null, confidence: 1 })))
  clear.mockClear()
  vi.stubGlobal('window', { electronAPI: { mfbMatchTracks: match, mfbClearCatalogue: clear, syncLibrary: vi.fn() } })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('library jobs', () => {
  it('match once per launch, however often the Library is opened', async () => {
    const { store, startLibraryJobs } = await setup([file('hit'), file('miss')])
    startLibraryJobs()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(match).toHaveBeenCalledTimes(1)
    expect(Object.keys(store.getState().pendingMatches)).toEqual(['hit'])
    expect(store.getState().mfbIndexing).toBe(false)

    startLibraryJobs()
    store.getState().setUserAccount({ ...user }) // re-read on every Library visit
    await vi.advanceTimersByTimeAsync(60_000)
    expect(match).toHaveBeenCalledTimes(1)
  })

  it('match files added later, but only the new ones', async () => {
    const { store, startLibraryJobs } = await setup([file('miss')])
    startLibraryJobs()
    await vi.advanceTimersByTimeAsync(10_000)
    store.getState().addFiles([file('hit')])
    await vi.advanceTimersByTimeAsync(10_000)
    expect(match.mock.calls[1][0].map((e) => e.id)).toEqual(['hit'])
  })

  it('drop results that arrive after cancelling', async () => {
    let finish = (): void => {}
    match.mockImplementation((es) => new Promise((r) => { finish = () => r(es.map((e) => ({ id: e.id, track: { id: 1 }, confidence: 1 }))) }))
    const { store, startLibraryJobs, cancelIndexing } = await setup([file('hit')])
    startLibraryJobs()
    await vi.advanceTimersByTimeAsync(2000)
    cancelIndexing()
    finish()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(store.getState().pendingMatches).toEqual({})
    expect(match).toHaveBeenCalledTimes(1)
  })

  it('stop at sign-out and match afresh for the next account', async () => {
    const { store, startLibraryJobs } = await setup([file('miss')])
    startLibraryJobs()
    await vi.advanceTimersByTimeAsync(10_000)
    store.getState().setUserAccount(null)
    clear.mockClear()
    store.getState().setUserAccount({ ...user, id: 8 })
    await vi.advanceTimersByTimeAsync(10_000)
    expect(clear).toHaveBeenCalledTimes(1)
    expect(match).toHaveBeenCalledTimes(2)
  })

  it('stop when the sign-in has expired', async () => {
    match.mockRejectedValue(new Error("Error invoking remote method 'mfb:matchTracks': Error: NOT_AUTHENTICATED"))
    const { store, startLibraryJobs } = await setup([file('hit')])
    startLibraryJobs()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(store.getState().mfbIndexing).toBe(false)
    expect(store.getState().files[0].mfbIndexed).toBe(false)
  })
})
