import type { MixSession } from '../library/store/libraryStore'
import { formatClock, formatFade, formatMinutes } from '../ui/format'

/** Plain-text export of a recorded session's tracklist + plan edits. */
export function sessionToText(session: MixSession): string {
  const rows = [
    ...session.played.map((p) => ({ atMs: p.atMs, kind: 'track' as const, title: p.title, artist: p.artist, tags: p.fromTags, fadeInMs: p.fadeInMs ?? 0 })),
    ...session.edits.map((e) => ({ atMs: e.atMs, kind: 'edit' as const, summary: e.summary })),
  ].sort((a, b) => a.atMs - b.atMs)
  const lines: string[] = [
    session.name,
    `${new Date(session.startedAt).toLocaleString()} · ${formatMinutes(session.durationMs)} · ${session.played.length} tracks`,
    '',
  ]
  for (const r of rows) {
    if (r.kind === 'track') {
      const tags = r.tags && r.tags.length ? `  [${r.tags.join(', ')}]` : ''
      const who = r.artist ? ` — ${r.artist}` : ''
      const xf = r.fadeInMs > 0 ? `  (↝ ${formatFade(r.fadeInMs)} crossfade in)` : ''
      lines.push(`${formatClock(r.atMs / 1000).padStart(6)}  ${r.title}${who}${tags}${xf}`)
    } else {
      lines.push(`${formatClock(r.atMs / 1000).padStart(6)}  · ${r.summary}`)
    }
  }
  return lines.join('\n')
}
