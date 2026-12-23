/** Matches local files to Music for Breathwork catalogue tracks by name. */

export interface CatalogueTrack {
  id: number
  title: string
  artist: string
  album: string
  slug?: string
  updated_at?: string | null
}

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'by', 'with'])

const GENERIC_FOLDER_TOKENS = new Set([
  'breathwork', 'imported', 'conformed', 'files', 'file', 'media', 'localized',
  'projects', 'project', 'session', 'sessions', 'mix', 'mixes',
  'library', 'audio', 'export', 'exports', 'backup', 'backups',
  'playlist', 'playlists', 'tracks', 'track', 'collection', 'redux',
  'hour', 'hours', 'volume', 'vol', 'set',
])

function isNameyFolder(name: string): boolean {
  if (!name.trim()) return false
  if (/\b(19|20)\d{2}\b/.test(name)) return false  // contains a year
  const tokens = normalize(name).split(' ').filter((t) => t.length > 1)
  if (tokens.length === 0) return false
  for (const t of tokens) if (GENERIC_FOLDER_TOKENS.has(t)) return false
  return true
}

function normalize(s: string | null | undefined): string {
  if (!s) return ''
  return s
    .toLowerCase()
    .replace(/\.[^.]+$/, '')        // strip file extension
    .replace(/^\d+[\s._-]+/, '')    // strip leading track numbers
    .replace(/[^a-z0-9\s]/g, ' ')  // punctuation → space
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenize(s: string | null | undefined): Set<string> {
  return new Set(
    normalize(s)
      .split(' ')
      .filter((t) => t.length > 1 && !STOP.has(t))
  )
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let intersection = 0
  for (const t of a) if (b.has(t)) intersection++
  return intersection / (a.size + b.size - intersection)
}

export interface MatchEntry {
  id: string
  filename: string
  artist: string
  folder_artist: string
  folder_album: string
}

interface PreparedTrack {
  track: CatalogueTrack
  title: Set<string>
  artist: Set<string>
  album: Set<string>
}

// Splitting every track into words again for every file was nearly all of the
// matching time, so keep the result for as long as the catalogue is cached.
const preparedCatalogues = new WeakMap<CatalogueTrack[], PreparedTrack[]>()

function prepareCatalogue(catalogue: CatalogueTrack[]): PreparedTrack[] {
  let prepared = preparedCatalogues.get(catalogue)
  if (!prepared) {
    prepared = catalogue.map((track) => ({
      track,
      title: tokenize(track.title),
      artist: tokenize(track.artist),
      album: tokenize(track.album),
    }))
    preparedCatalogues.set(catalogue, prepared)
  }
  return prepared
}

/** Build a scorer (0–1) for one file, to run against many tracks. */
function scorerFor(entry: MatchEntry): (track: PreparedTrack) => number {
  // Split the raw filename on " - " before normalizing so the dash isn't stripped first
  const rawBase = entry.filename.replace(/\.[^.]+$/, '')
  const rawParts = rawBase.split(/\s+-\s+/)
  const hasArtistPart = rawParts.length >= 2
  const fileTokens = tokenize(entry.filename)
  const titleOnlyTokens = hasArtistPart ? tokenize(rawParts[rawParts.length - 1]) : fileTokens

  // ID3 artist always trusted; filename "Artist - Title" pattern used as fallback;
  // folder names only count if they look like real names
  const artistSources = [
    entry.artist,
    hasArtistPart ? rawParts[0] : '',
    isNameyFolder(entry.folder_artist) ? entry.folder_artist : '',
  ].filter(Boolean).map(tokenize)
  // Album context only counts when the folder name looks like a real album title
  const albumTokens = tokenize(isNameyFolder(entry.folder_album) ? entry.folder_album : '')

  return (track) => {
    const titleScore = Math.max(jaccard(fileTokens, track.title), jaccard(titleOnlyTokens, track.title))
    // Hard reject: title must match something
    if (titleScore === 0) return 0

    const albumScore = jaccard(albumTokens, track.album)
    if (artistSources.length === 0) return titleScore * 0.7 + albumScore * 0.1

    // When we have artist context, weight it heavily — title alone isn't enough
    const artistScore = Math.max(...artistSources.map((a) => jaccard(a, track.artist)))
    if (artistScore === 0) {
      // Artist is completely wrong — cap below the auto-match threshold so it
      // still surfaces in manual ranked results but never gets auto-suggested
      return Math.min(titleScore * 0.45 + albumScore * 0.1, 0.22)
    }
    return titleScore * 0.45 + artistScore * 0.45 + albumScore * 0.1
  }
}

/** The highest-scoring track; the first in catalogue order wins a tie. */
export function bestMatch(entry: MatchEntry, catalogue: CatalogueTrack[]): { track: CatalogueTrack | null; score: number } {
  const score = scorerFor(entry)
  let best: { track: CatalogueTrack | null; score: number } = { track: null, score: 0 }
  for (const prepared of prepareCatalogue(catalogue)) {
    const s = score(prepared)
    if (s > best.score) best = { track: prepared.track, score: s }
  }
  return best
}

/** The top few candidates, for picking a match by hand. */
export function rankMatches(entry: MatchEntry, catalogue: CatalogueTrack[]): { id: number; title: string; artist: string; album: string; score: number }[] {
  const score = scorerFor(entry)
  return prepareCatalogue(catalogue)
    .map((p) => ({ id: p.track.id, title: p.track.title, artist: p.track.artist, album: p.track.album, score: score(p) }))
    .filter((r) => r.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
}
