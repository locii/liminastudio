import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LibraryFile } from '../types'
import { useLibraryStore } from '../store/libraryStore'
import { runMfbRefresh } from './mfbSync'

const V1 = '2026-01-01T00:00:00+00:00'
const V2 = '2026-02-01T00:00:00+00:00'
const file = (trackId: number, extra: Partial<LibraryFile> = {}): LibraryFile => ({
  id: `f${trackId}`, fileName: `${trackId}.mp3`, trackTitle: '', tags: ['mine', 'Old'], mfbTags: ['Old'], peaks: [],
  mfbTrackId: trackId, mfbApplied: true, mfbSyncedAt: V1, ...extra,
} as unknown as LibraryFile)

const getMap = vi.fn<() => Promise<Record<number, string | null>>>()
const getTrack = vi.fn<(id: number) => Promise<unknown>>()
const refused = new Error("Error invoking remote method 'mfb:getTrack': Error: PRO_REQUIRED")

const fileOf = (id: number): LibraryFile => useLibraryStore.getState().files.find((f) => f.mfbTrackId === id)!
const statuses = (): string[] => useLibraryStore.getState().mfbRefresh.items.map((i) => i.status)
async function run(opts?: { force?: boolean }): Promise<number[]> {
  getTrack.mockClear()
  const done = runMfbRefresh(opts)
  await vi.advanceTimersByTimeAsync(20_000)
  await done
  return getTrack.mock.calls.map(([id]) => id)
}

beforeEach(() => {
  vi.useFakeTimers()
  getTrack.mockReset().mockImplementation(async (id) => ({ id, tags: { Mood: [{ id: 1, name: 'New' }] } }))
  vi.stubGlobal('window', { electronAPI: { mfbGetUpdatedMap: getMap, mfbGetTrack: getTrack } })
  useLibraryStore.setState({
    userAccount: { id: 7, name: 'A', email: 'a@example.test' },
    mfbRefresh: { running: false, done: 0, total: 0, items: [] },
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('runMfbRefresh', () => {
  it('leaves out tracks a free account cannot open, and picks them up again with Pro', async () => {
    const before = [file(1), file(2), file(3, { mfbSyncedAt: undefined })]
    useLibraryStore.setState({ files: before })

    getMap.mockResolvedValue({ 1: V2 })
    expect(await run()).toEqual([1])
    expect(fileOf(1)).toMatchObject({ tags: ['New', 'mine'], mfbSyncedAt: V2 })
    expect(fileOf(2)).toBe(before[1])
    expect(fileOf(3)).toBe(before[2])

    getMap.mockResolvedValue({ 1: V2, 2: V2, 3: V1 })
    expect(await run()).toEqual([2, 3])
    expect(fileOf(3)).toMatchObject({ tags: ['New', 'mine'], mfbSyncedAt: V1 })
  })

  it('asks for nothing when a free account has no tracks at all', async () => {
    useLibraryStore.setState({ files: [file(1), file(2)] })
    getMap.mockResolvedValue({})
    expect(await run()).toEqual([])
    expect(statuses()).toEqual([])
  })

  it('still tries everything if the list could not be loaded', async () => {
    useLibraryStore.setState({ files: [file(1), file(2)] })
    getMap.mockRejectedValue(new Error('timeout'))
    expect(await run()).toEqual([1, 2])
  })

  it('still syncs a listed track that has no date', async () => {
    useLibraryStore.setState({ files: [file(1)] })
    getMap.mockResolvedValue({ 1: null })
    expect(await run()).toEqual([1])
  })

  it('tells a refused track from a failed one on a full rescan, and keeps its data', async () => {
    const before = [file(1), file(2), file(3)]
    useLibraryStore.setState({ files: before })
    getMap.mockResolvedValue({ 1: V1 })
    getTrack.mockImplementation(async (id) => {
      if (id === 2) throw refused
      if (id === 3) throw new Error('timeout')
      return { id, tags: {} }
    })
    expect(await run({ force: true })).toEqual([1, 2, 3])
    expect(statuses()).toEqual(['synced', 'needsPro', 'failed'])
    expect(fileOf(2)).toBe(before[1])
  })
})
