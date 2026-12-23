import { useLibraryStore } from '../store/libraryStore'
import type { LibraryFile, MfbMatch } from '../types'
import { runCueScan } from './cueScan'
import { runFeatureScan } from './featureScan'
import { runMfbRefresh } from './mfbSync'
import { syncLibraryToMfb } from './syncLibrary'

/**
 * The Library's background work: matching files to Music for Breathwork,
 * syncing, and the local audio scans.
 *
 * This lives outside React on purpose. The Library screen unmounts whenever the
 * user switches workspace, and when these jobs belonged to it every return visit
 * reset the unmatched files, matched them all again and re-sent the library.
 * Now each job starts once per launch (or sign-in) and carries on regardless of
 * which screen is showing.
 */

const BATCH_SIZE = 50
const BATCH_DELAY_MS = 1500

let started = false
let scansScheduled = false
let syncedUserId: number | null = null

/** Start the jobs on the first Library visit. Later calls do nothing. */
export function startLibraryJobs(): void {
  if (started) return
  started = true
  check()
  useLibraryStore.subscribe((state, prev) => {
    if (state.catalogueLoaded !== prev.catalogueLoaded || state.userAccount !== prev.userAccount) check()
    if (prev.catalogueLoaded && state.files.length > prev.files.length) onFilesAdded()
  })
}

function check(): void {
  const { catalogueLoaded, userAccount, resetUnmatchedIndexing } = useLibraryStore.getState()
  if (!catalogueLoaded) return

  if (!scansScheduled) {
    scansScheduled = true
    // Low priority, and features last so matching gets first crack at real ones.
    setTimeout(() => { void runCueScan() }, 4000)
    setTimeout(() => { void runFeatureScan() }, 15000)
  }

  // Compare ids: the account is re-read (as a new object) on every Library visit.
  const userId = userAccount?.id ?? null
  if (userId === syncedUserId) return
  syncedUserId = userId
  // Matches and private tracks belong to an account; never carry them over.
  void window.electronAPI.mfbClearCatalogue()
  if (userId === null) { cancelIndexing(); return }

  // Give files that didn't match last time a fresh attempt.
  resetUnmatchedIndexing()
  startIndexing()
  void syncLibraryToMfb()
  // Deferred so it doesn't compete with matching for the API.
  setTimeout(() => { void runMfbRefresh() }, 8000)
}

function onFilesAdded(): void {
  const { files, mfbIndexing } = useLibraryStore.getState()
  // A run in progress picks new files up by itself.
  if (!stoppedByUser && !mfbIndexing) startIndexing(5000)
  if (files.some((f) => !f.cuesAnalyzed)) void runCueScan()
  if (files.some((f) => !f.audioFeatures && !f.featuresAnalyzed)) void runFeatureScan()
}

// ── Matching ────────────────────────────────────────────────────────────────

// Each run has a number; starting or cancelling moves it on, so an older run
// stops at its next step and its late results are dropped.
let currentRun = 0
let stoppedByUser = false

function unmatchedFiles(): LibraryFile[] {
  const { files, pendingMatches } = useLibraryStore.getState()
  return files.filter((f) => !f.mfbIndexed && !f.mfbMatchRejected && !pendingMatches[f.id])
}

/** Match every file that hasn't been tried yet, replacing any run in progress. */
export function startIndexing(delayMs = 1000): void {
  if (!useLibraryStore.getState().userAccount) return
  stoppedByUser = false
  const run = ++currentRun
  const hasWork = unmatchedFiles().length > 0
  useLibraryStore.getState().setMfbIndexing(hasWork)
  if (hasWork) void matchInBatches(run, delayMs)
}

export function cancelIndexing(): void {
  stoppedByUser = true
  currentRun++
  useLibraryStore.getState().setMfbIndexing(false)
}

async function matchInBatches(run: number, delayMs: number): Promise<void> {
  await sleep(delayMs)
  while (run === currentRun) {
    const batch = unmatchedFiles().slice(0, BATCH_SIZE)
    if (batch.length === 0) { useLibraryStore.getState().setMfbIndexing(false); return }

    const matches: Record<string, MfbMatch> = {}
    try {
      const results = await window.electronAPI.mfbMatchTracks(batch.map((f) => ({
        id: f.id,
        filename: f.fileName,
        artist: f.artist,
        folder_artist: f.artistPathGuess,
        folder_album: f.albumPathGuess,
      })))
      for (const r of results) if (r.track) matches[r.id] = r.track
    } catch (err) {
      // Electron wraps errors from the main process, so look inside the message.
      if (err instanceof Error && err.message.includes('NOT_AUTHENTICATED')) {
        console.warn('[mfb:match] not authenticated — indexing stopped')
        if (run === currentRun) cancelIndexing()
        return
      }
      console.error('[mfb:match] error', err)
    }
    if (run !== currentRun) return
    // Failed batches count as tried too; the next launch tries them again.
    useLibraryStore.getState().recordMatchResults(batch.map((f) => f.id), matches)
    await sleep(BATCH_DELAY_MS)
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
