import type { LibraryFile } from '../types'
import { albumSortKey, artistSortKey } from './libraryTrackDisplay'
import type { SortKey } from './fileColumns'

const HOUR_TAGS = new Set([
  'call to adventure', 'jumpstart', 'first hour', 'second hour transition',
  'second hour', 'breakthrough tension', 'breakthrough', 'breakthrough release',
  'third hour transition', 'third hour',
])

/** The tags that place a track in the session, e.g. "first hour". */
export function hourTagsForFile(tags: readonly string[]): string[] {
  return tags.filter((t) => HOUR_TAGS.has(t.toLowerCase()))
}

export type SortDir = 'asc' | 'desc'
export type SortEntry = { key: SortKey; dir: SortDir }

/** Sort order after clicking a column. Shift-click adds the column, flips it, then drops it. */
export function nextSort(sorts: SortEntry[], key: SortKey, add: boolean): SortEntry[] {
  const current = sorts.find((e) => e.key === key)
  if (add) {
    if (!current) return [...sorts, { key, dir: 'asc' }]
    if (current.dir === 'asc') return sorts.map((e) => (e.key === key ? { key, dir: 'desc' } : e))
    return sorts.filter((e) => e.key !== key)
  }
  return [{ key, dir: sorts.length === 1 && current?.dir === 'asc' ? 'desc' : 'asc' }]
}

function afValue(f: LibraryFile, key: SortKey): number | null {
  const af = f.audioFeatures
  if (!af) return null
  switch (key) {
    case 'intensity': return af.intensity
    case 'affective': return af.affective_intensity
    case 'activation': return af.activation_intensity
    case 'spaciousness': return af.spaciousness
    case 'tension': return af.tension
    case 'energy': return af.energy
    case 'valence': return af.valence
    case 'danceability': return af.danceability
    default: return null
  }
}

export function sortFiles(files: LibraryFile[], sorts: SortEntry[]): LibraryFile[] {
  if (sorts.length === 0) return files
  return [...files].sort((a, b) => {
    for (const { key, dir } of sorts) {
      const mul = dir === 'asc' ? 1 : -1
      let c = 0
      switch (key) {
        case 'fileName':
          c = (a.trackTitle || a.fileName).localeCompare(b.trackTitle || b.fileName, undefined, { sensitivity: 'base' }) * mul
          break
        case 'artist':
          c = artistSortKey(a).localeCompare(artistSortKey(b), undefined, { sensitivity: 'base' }) * mul
          break
        case 'album':
          c = albumSortKey(a).localeCompare(albumSortKey(b), undefined, { sensitivity: 'base' }) * mul
          break
        case 'hour':
          c = (hourTagsForFile(a.tags)[0] ?? '').localeCompare(hourTagsForFile(b.tags)[0] ?? '', undefined, { sensitivity: 'base' }) * mul
          break
        case 'duration': c = (a.duration - b.duration) * mul; break
        case 'format': c = a.format.localeCompare(b.format, undefined, { sensitivity: 'base' }) * mul; break
        case 'fileSize': c = (a.fileSize - b.fileSize) * mul; break
        case 'dateAdded': {
          const ta = Date.parse(a.dateAdded) || 0
          const tb = Date.parse(b.dateAdded) || 0
          c = (ta - tb) * mul
          break
        }
        default: {
          const va = afValue(a, key)
          const vb = afValue(b, key)
          if (va === null && vb === null) break
          if (va === null) return 1   // nulls always last
          if (vb === null) return -1
          c = (va - vb) * mul
        }
      }
      if (c !== 0) return c
    }
    return a.id.localeCompare(b.id)
  })
}
