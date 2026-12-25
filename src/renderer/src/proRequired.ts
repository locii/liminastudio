/** Shown when an account without Pro asks for a track it can't open. */
export const PRO_LIBRARY_MESSAGE =
  "The Music for Breathwork track library needs Pro. If your Pro ends, you can still use tracks in playlists you've already built."

/** True if the service refused a track because the account doesn't have Pro. */
export function isProRequired(err: unknown): boolean {
  // Electron wraps errors from the main process, so look inside the message.
  return err instanceof Error && err.message.includes('PRO_REQUIRED')
}
