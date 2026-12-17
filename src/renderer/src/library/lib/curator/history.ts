import type { MixSession } from '../../store/libraryStore'

/**
 * fileId → how many recorded sessions ago it last played (1 = the most recent
 * session), looking back `window` sessions. Feeds the curator's freshness score.
 */
export function recentFileIds(sessions: MixSession[], window = 4): Map<string, number> {
  const out = new Map<string, number>()
  const latestFirst = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, window)
  latestFirst.forEach((s, i) => {
    for (const p of s.played) if (!out.has(p.fileId)) out.set(p.fileId, i + 1)
  })
  return out
}
