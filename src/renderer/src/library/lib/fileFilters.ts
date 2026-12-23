import type { LibraryFile } from '../types'
import { displayedAlbum, displayedArtist } from './libraryTrackDisplay'

/** `q` is trimmed and lower case. Looks in titles, file names, tags, artists and albums. */
export function matchesQuery(f: LibraryFile, q: string): boolean {
  return [f.trackTitle, f.fileName, ...f.tags, f.artist, f.artistPathGuess, displayedArtist(f), f.album, f.albumPathGuess, displayedAlbum(f)]
    .some((text) => text.toLowerCase().includes(q))
}

/** Files linked to the same online track as another file. */
export function findDuplicateIds(files: LibraryFile[]): Set<string> {
  const idsByTrack = new Map<number, string[]>()
  for (const f of files) {
    if (f.mfbTrackId === null) continue
    const ids = idsByTrack.get(f.mfbTrackId)
    if (ids) ids.push(f.id)
    else idsByTrack.set(f.mfbTrackId, [f.id])
  }
  return new Set([...idsByTrack.values()].filter((ids) => ids.length > 1).flat())
}
