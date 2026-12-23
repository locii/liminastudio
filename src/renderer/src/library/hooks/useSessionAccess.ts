import { useLibraryStore } from '../store/libraryStore'

// Accounts that can publish system presets. The server enforces this too:
// keep in step with SessionPresetController::ADMIN_IDS.
const PRESET_ADMIN_IDS = [1, 117]

/**
 * What this account can do in Session Mode. Building and playing a mix is free;
 * recording, templates and saved sessions are Pro. For now, signing in is what
 * makes you Pro: put the real entitlement here when there is one.
 */
export function useSessionAccess(): { isPro: boolean; isAdmin: boolean } {
  const id = useLibraryStore((s) => s.userAccount?.id)
  return { isPro: id !== undefined, isAdmin: id !== undefined && PRESET_ADMIN_IDS.includes(id) }
}
