/** Shown when a free account asks for a track outside its own playlists. */
export const PRO_LIBRARY_MESSAGE =
  'The full track library is part of Music for Breathwork Pro. A free account can use the tracks in your own playlists.'

/** True if the service refused a track because the account doesn't have Pro. */
export function isProRequired(err: unknown): boolean {
  // Electron wraps errors from the main process, so look inside the message.
  return err instanceof Error && err.message.includes('PRO_REQUIRED')
}
