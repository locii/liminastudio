import { useLibraryStore } from '../../library/store/libraryStore'
import { artistNames } from '../../library/lib/mfbMatch'
import { hourPhase, mfbTagNames } from '../../library/lib/mfbTags'
import type { LibraryFile, MfbTrackDetail } from '../../library/types'
import type { Clip } from '../types'

/** What a clip shows about its track (Now Playing, properties, tracklist). */
export type ClipMetadata = Pick<
  Clip, 'mfbTrackId' | 'mfbTrackTitle' | 'mfbArtist' | 'mfbAlbumImageUrl' | 'mfbTags' | 'mfbBreathworkPhase'
>

export function metadataFromTrack(track: MfbTrackDetail): ClipMetadata {
  return {
    mfbTrackId: track.id,
    mfbTrackTitle: track.title,
    mfbArtist: artistNames(track.artists),
    mfbAlbumImageUrl: track.album?.image_url ?? undefined,
    mfbTags: mfbTagNames(track.tags),
    mfbBreathworkPhase: hourPhase(track.tags),
  }
}

/** Details for an audio file from its matched Library entry, or null if none. */
export async function metadataFromLibrary(filePath: string): Promise<ClipMetadata | null> {
  await catalogueReady()
  const file = findLibraryFile(filePath, useLibraryStore.getState().files)
  if (!file?.mfbTrackId) return null
  return {
    mfbTrackId: file.mfbTrackId,
    mfbTrackTitle: file.trackTitle || undefined,
    mfbArtist: file.artist || undefined,
    mfbAlbumImageUrl: file.albumImageUrl ?? undefined,
    mfbTags: file.tags,
    mfbBreathworkPhase: file.breathworkPhase,
  }
}

/** A mix can open while the library is still loading from disk. */
function catalogueReady(): Promise<void> {
  if (useLibraryStore.getState().catalogueLoaded) return Promise.resolve()
  return new Promise((resolve) => {
    const stop = useLibraryStore.subscribe((s) => { if (s.catalogueLoaded) { stop(); resolve() } })
  })
}

const nameStem = (path: string): string =>
  (path.split(/[\\/]/).pop() ?? path)
    .replace(/\.[^.]+$/, '')
    .normalize('NFC').toLowerCase().replace(/['‘’ʼ]/g, '').replace(/\s+/g, ' ').trim()

interface Index { byPath: Map<string, LibraryFile>; stems: { stem: string; file: LibraryFile }[] }
const indexes = new WeakMap<LibraryFile[], Index>() // opening a mix looks up every clip

/** Find a file by path, else by name: copies, conversions to another format and
 *  exports with a suffix ("Song 48000 1.wav") are the same recording. */
export function findLibraryFile(filePath: string, files: LibraryFile[]): LibraryFile | undefined {
  let index = indexes.get(files)
  if (!index) {
    index = {
      byPath: new Map(files.map((f) => [f.filePath, f])),
      stems: files.map((file) => ({ stem: nameStem(file.fileName), file })),
    }
    indexes.set(files, index)
  }
  const exact = index.byPath.get(filePath)
  if (exact) return exact
  const stem = nameStem(filePath)
  return (
    index.stems.find((e) => e.stem === stem) ??
    index.stems.find((e) => stem.startsWith(`${e.stem} `) || e.stem.startsWith(`${stem} `))
  )?.file
}
