import { useEffect, useRef } from 'react'
import { useLibraryStore } from './library/store/libraryStore'
import { useUIStore } from './uiStore'

const SAVE_DELAY_MS = 800
const SAVE_MAX_WAIT_MS = 10_000

/**
 * Restores the login session and loads the catalogue from disk once at app start
 * — regardless of which surface is showing — and persists the catalogue
 * (debounced) whenever it changes.
 *
 * This used to live inside the Library screen (catalogue load in App.tsx, auth
 * restore in AccountButton), which meant that on restart — the app opens on Home
 * — neither ran: `watchedFolders` / `userAccount` stayed at their empty defaults
 * and Home wrongly showed new-user onboarding even though a real library and
 * login existed. Bootstrapping here, at the umbrella level, guarantees the store
 * reflects the on-disk library and session before any surface decides new-user
 * state. The only things that force new-user mode when a library exists are the
 * dev toggles: "Reset to new user" (devSkipLoad) and "set empty state"
 * (devForceEmpty).
 */
export function useCatalogueBootstrap(): void {
  const loadedRef = useRef(false)
  const devSkipLoad = useUIStore((s) => s.devSkipLoad)

  // Initial bootstrap — runs exactly once.
  useEffect(() => {
    if (loadedRef.current) return
    loadedRef.current = true

    const store = useLibraryStore.getState()

    if (import.meta.env.DEV && devSkipLoad) {
      // Dev "Reset to new user" — start fully fresh: skip disk load and session
      // restore so the whole new-user flow (sign-in → add music) is visible.
      store.setCatalogueLoaded(true)
      return
    }

    // Resolve session + catalogue together, then commit both before flipping the
    // loaded gate — so Home never flashes the sign-in step for a logged-in user.
    Promise.all([
      window.electronAPI.loadCatalogue(),
      window.electronAPI.authMe().catch(() => null),
    ]).then(([{ data, restoredFromBackup }, user]) => {
      if (user) store.setUserAccount(user)
      if (data) store.loadCatalogue(data)
      else store.setCatalogueLoaded(true)
      if (restoredFromBackup) store.setRestoredFromBackup(true)
    })
  }, [devSkipLoad])

  // Persist the catalogue whenever it changes — debounced so rapid updates don't race.
  // Only persisted slices count: selection, search, previews and Auto-Mix playback
  // (which updates every frame) used to keep resetting the debounce, so edits made
  // during a session weren't written until playback stopped.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let waitingSince = 0
    return useLibraryStore.subscribe((s, prev) => {
      if (!s.catalogueLoaded) return
      const changed =
        s.watchedFolders !== prev.watchedFolders ||
        s.files !== prev.files ||
        s.removedFiles !== prev.removedFiles ||
        s.playlistSessions !== prev.playlistSessions ||
        s.mixFadeIns !== prev.mixFadeIns ||
        s.mixFadeMs !== prev.mixFadeMs ||
        s.savedMixes !== prev.savedMixes ||
        s.mixSessions !== prev.mixSessions ||
        s.catalogueLoaded !== prev.catalogueLoaded
      if (!changed) return
      if (timer) clearTimeout(timer)
      else waitingSince = Date.now()
      // Background scans change a file several times a second for as long as they
      // run, so cap the wait or nothing would be saved until they finish.
      const wait = Math.max(0, Math.min(SAVE_DELAY_MS, waitingSince + SAVE_MAX_WAIT_MS - Date.now()))
      timer = setTimeout(() => {
        timer = null
        window.electronAPI.saveCatalogue(useLibraryStore.getState().toCatalogue())
      }, wait)
    })
  }, [])
}
