import { describe, expect, it } from 'vitest'
import type { LibraryFile } from '../types'
import { FILE_COLUMNS, gripTouchesHour, hourCellWidth, resizeColumns, tableWidth } from './fileColumns'
import type { ColumnWidths } from './fileColumns'
import { findDuplicateIds, matchesQuery } from './fileFilters'
import { nextSort, sortFiles } from './fileSort'

function file(id: string, over: Partial<LibraryFile> = {}): LibraryFile {
  return {
    id, fileName: `${id}.mp3`, trackTitle: '', artist: '', album: '', artistPathGuess: '', albumPathGuess: '',
    tags: [], mfbTrackId: null, duration: 0, fileSize: 0, format: 'mp3', dateAdded: '', audioFeatures: null,
    ...over,
  } as LibraryFile
}
const ids = (files: LibraryFile[]): string => files.map((f) => f.id).join('')
const intensity = (n: number): Partial<LibraryFile> => ({ audioFeatures: { intensity: n } as LibraryFile['audioFeatures'] })

describe('sortFiles', () => {
  it('sorts by the title shown, not the file name', () => {
    expect(ids(sortFiles([file('a', { trackTitle: 'Zebra' }), file('b')], [{ key: 'fileName', dir: 'asc' }]))).toBe('ba')
  })
  it('keeps files without scores last in both directions', () => {
    const files = [file('a'), file('b', intensity(0.2)), file('c', intensity(0.9))]
    expect(ids(sortFiles(files, [{ key: 'intensity', dir: 'asc' }]))).toBe('bca')
    expect(ids(sortFiles(files, [{ key: 'intensity', dir: 'desc' }]))).toBe('cba')
  })
  it('uses the second column to break ties', () => {
    const files = [file('a', { format: 'mp3', duration: 1 }), file('b', { format: 'mp3', duration: 2 }), file('c', { format: 'aac', duration: 3 })]
    expect(ids(sortFiles(files, [{ key: 'format', dir: 'asc' }, { key: 'duration', dir: 'desc' }]))).toBe('cba')
  })
})

describe('nextSort', () => {
  it('flips the direction when the same column is clicked again', () => {
    const once = nextSort([], 'album', false)
    expect(once).toEqual([{ key: 'album', dir: 'asc' }])
    expect(nextSort(once, 'album', false)).toEqual([{ key: 'album', dir: 'desc' }])
    expect(nextSort(nextSort(once, 'album', false), 'album', false)).toEqual(once)
  })
  it('adds, flips, then drops a column with shift', () => {
    const one = nextSort([], 'artist', false)
    const two = nextSort(one, 'album', true)
    expect(two).toEqual([{ key: 'artist', dir: 'asc' }, { key: 'album', dir: 'asc' }])
    const flipped = nextSort(two, 'album', true)
    expect(flipped[1]).toEqual({ key: 'album', dir: 'desc' })
    expect(nextSort(flipped, 'album', true)).toEqual(one)
  })
  it('goes back to a single column on a plain click', () => {
    expect(nextSort([{ key: 'artist', dir: 'asc' }, { key: 'album', dir: 'asc' }], 'artist', false)).toEqual([{ key: 'artist', dir: 'asc' }])
  })
})

describe('filters', () => {
  it('finds a file by title, tag or guessed artist', () => {
    const f = file('a', { trackTitle: 'Ocean', tags: ['First Hour'], artistPathGuess: 'Anugama' })
    expect(['ocean', 'first', 'anug', 'a.mp3'].every((q) => matchesQuery(f, q))).toBe(true)
    expect(matchesQuery(f, 'forest')).toBe(false)
  })
  it('reports files linked to the same track, but not unlinked ones', () => {
    const files = [file('a', { mfbTrackId: 1 }), file('b', { mfbTrackId: 1 }), file('c', { mfbTrackId: 2 }), file('d'), file('e')]
    expect([...findDuplicateIds(files)]).toEqual(['a', 'b'])
  })
})

describe('columns', () => {
  const widths = Object.fromEntries(FILE_COLUMNS.map((c) => [c.id, 100])) as ColumnWidths
  it('takes width from the next column, so the table keeps its size', () => {
    const next = resizeColumns(0, widths, 20)
    expect(next).toMatchObject({ name: 120, artist: 80 })
    expect(tableWidth(next)).toBe(tableWidth(widths))
  })
  it('stops at the smallest width of either column', () => {
    expect(resizeColumns(1, widths, 999)).toMatchObject({ artist: 140, album: 60 })
    expect(resizeColumns(1, widths, -999)).toMatchObject({ artist: 60, album: 140 })
  })
  it('knows which handles move the hour column', () => {
    expect(FILE_COLUMNS.map((_, i) => gripTouchesHour(i)).flatMap((t, i) => (t ? [i] : []))).toEqual([2, 3])
  })
  it('makes room for every hour tag', () => {
    expect(hourCellWidth([])).toBe(0)
    expect(hourCellWidth(['first hour'])).toBe(75)
    expect(hourCellWidth(['first hour', 'first hour'])).toBe(146)
  })
})
