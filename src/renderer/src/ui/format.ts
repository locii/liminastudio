/** Shared text for times, lengths and file sizes. Everything rounds before it
 *  splits into parts, so 59.96 s can't read "0:60.0". */

const pad = (n: number): string => String(n).padStart(2, '0')

/** Position in a track, "75:09". Minutes keep counting past the hour. */
export function formatClock(seconds: number): string {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return `${Math.floor(s / 60)}:${pad(s % 60)}`
}

/** Length of a file or mix, "3:07" or "1:02:07"; "—" when unknown. */
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds)) return '—'
  const s = Math.floor(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

/** To a tenth of a second, "0:07.3" or "1:02:07.3". For cue points and trims. */
export function formatTenths(seconds: number): string {
  const tenths = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds * 10)) : 0
  const s = Math.floor(tenths / 10)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rest = `${pad(s % 60)}.${tenths % 10}`
  return h > 0 ? `${h}:${pad(m)}:${rest}` : `${m}:${rest}`
}

/** Rough length of a session, "42m" or "2h 5m". */
export function formatMinutes(ms: number): string {
  const min = Math.round(ms / 60_000)
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`
  if (bytes >= 1e3) return `${Math.round(bytes / 1e3)} KB`
  return `${bytes || 0} B`
}

/** Length in words, "45s" or "3m 20s". Rounds first, so 239.6 s isn't "3m 60s". */
export function formatSeconds(seconds: number): string {
  const total = Math.round(seconds)
  if (total < 60) return `${total}s`
  return total % 60 > 0 ? `${Math.floor(total / 60)}m ${total % 60}s` : `${Math.floor(total / 60)}m`
}

/** Length of a fade, "8s" or "7.5s". */
export function formatFade(ms: number): string {
  return `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 1)}s`
}
