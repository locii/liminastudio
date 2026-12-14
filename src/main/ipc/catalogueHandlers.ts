import { ipcMain, app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { Catalogue } from '../../shared/types'

const BACKUP_COUNT = 5
// Written once after a successful legacy migration so we never re-run it.
const MIGRATION_FLAG = 'legacy-migrated.flag'

function cataloguePath(): string {
  return join(app.getPath('userData'), 'catalogue.json')
}

function backupPath(n: number): string {
  return join(app.getPath('userData'), `catalogue.${n}.json`)
}

function migrationFlagPath(): string {
  return join(app.getPath('userData'), MIGRATION_FLAG)
}

function fileCount(catalogue: Catalogue): number {
  return catalogue.files?.length ?? 0
}

function hasContent(catalogue: Catalogue): boolean {
  return (catalogue.watchedFolders?.length ?? 0) > 0 || fileCount(catalogue) > 0
}

const DAY_MS = 24 * 60 * 60 * 1000
// A catalogue under half the size of the newest backup is more likely damaged
// (e.g. cloud files read as missing) than deliberately pruned. Hold the backups
// back for this long rather than rotating a good copy out.
const SHRINK_RATIO = 0.5
const SHRINK_HOLD_MS = 7 * DAY_MS

async function mtimeAndSize(p: string): Promise<{ mtimeMs: number; size: number } | null> {
  try {
    const st = await fs.stat(p)
    return { mtimeMs: st.mtimeMs, size: st.size }
  } catch {
    return null
  }
}

/** Shift catalogue.N.json down a slot and copy the current catalogue into slot 1.
 *  Without `force`, runs at most once a day — rotating on every load let a few
 *  quick restarts turn all five backups into copies of the same file — and is
 *  skipped while the current catalogue looks like a damaged, shrunken copy. */
async function rotateBackups(current: string, opts: { force?: boolean } = {}): Promise<void> {
  const cur = await mtimeAndSize(current)
  if (!cur) return // nothing to back up on first run
  const newest = await mtimeAndSize(backupPath(1))

  if (!opts.force && newest) {
    const age = Date.now() - newest.mtimeMs
    if (age < DAY_MS) return
    if (cur.size < newest.size * SHRINK_RATIO && age < SHRINK_HOLD_MS) {
      console.warn(`[catalogue] not rotating backups: catalogue is ${cur.size} bytes vs ${newest.size} in the newest backup`)
      return
    }
  }

  // Renames are atomic and copy no data; only slot 1 needs a real copy.
  for (let i = BACKUP_COUNT - 1; i >= 1; i--) {
    try { await fs.rename(backupPath(i), backupPath(i + 1)) } catch { /* slot missing */ }
  }
  await fs.copyFile(current, backupPath(1))
  // copyFile keeps the source's mtime on macOS; slot 1's mtime must record when
  // the rotation happened, since that's what the once-a-day check reads.
  const now = new Date()
  await fs.utimes(backupPath(1), now, now)
}

/** Legacy app dirs that may hold a richer library catalogue. Ordered by priority
 *  (first dir with content wins). Includes prior product names so that renaming
 *  to "Limina Studio" (a new userData dir) still imports an existing library:
 *  the standalone Library app, and the earlier "Limina Mix" builds. */
const LEGACY_APP_DIRS = ['limina-library', 'Limina Library', 'Limina Mix', 'limina-mix']

async function findLegacyCatalogue(): Promise<{ catalogue: Catalogue; path: string } | null> {
  const appData = app.getPath('appData')
  for (const dir of LEGACY_APP_DIRS) {
    try {
      const p = join(appData, dir, 'catalogue.json')
      const json = await fs.readFile(p, 'utf-8')
      const catalogue = JSON.parse(json) as Catalogue
      if (hasContent(catalogue)) return { catalogue, path: p }
    } catch { /* not found or corrupt */ }
  }
  return null
}

async function migrationAlreadyDone(): Promise<boolean> {
  try { await fs.access(migrationFlagPath()); return true } catch { return false }
}

async function writeMigrationFlag(): Promise<void> {
  await fs.writeFile(migrationFlagPath(), new Date().toISOString(), 'utf-8')
}

export function registerCatalogueHandlers(): void {
  ipcMain.handle('catalogue:load', async (): Promise<{ data: Catalogue | null; restoredFromBackup: boolean }> => {
    const path = cataloguePath()

    // Read the current catalogue (may or may not have content).
    let current: Catalogue | null = null
    try {
      const json = await fs.readFile(path, 'utf-8')
      const parsed = JSON.parse(json) as Catalogue
      if (hasContent(parsed)) current = parsed
    } catch { /* missing or corrupt */ }

    // One-time migration: if the legacy Library app has more tracks than the
    // current catalogue, import it. Skipped if the flag file exists (already done).
    if (!(await migrationAlreadyDone())) {
      const legacy = await findLegacyCatalogue()
      if (legacy && fileCount(legacy.catalogue) > (current ? fileCount(current) : 0)) {
        console.log(`[catalogue] migrating from ${legacy.path} (${fileCount(legacy.catalogue)} files vs current ${(current ? fileCount(current) : 0)} files)`)
        // Back up the current catalogue before overwriting.
        if (current) await rotateBackups(path, { force: true }).catch(() => {})
        const legacyJson = JSON.stringify(legacy.catalogue, null, 2)
        await fs.writeFile(path, legacyJson, 'utf-8')
        await writeMigrationFlag()
        return { data: legacy.catalogue, restoredFromBackup: false }
      }
      // No better legacy data found — still mark migration as done so we don't
      // re-check on every launch.
      await writeMigrationFlag()
    }

    // Use the current catalogue if it has content.
    if (current) {
      rotateBackups(path).catch(() => {})
      return { data: current, restoredFromBackup: false }
    }

    // Try numbered backups.
    for (let i = 1; i <= BACKUP_COUNT; i++) {
      try {
        const json = await fs.readFile(backupPath(i), 'utf-8')
        const catalogue = JSON.parse(json) as Catalogue
        if (hasContent(catalogue)) {
          fs.writeFile(path, json, 'utf-8').catch(() => {})
          return { data: catalogue, restoredFromBackup: true }
        }
      } catch { /* slot missing or corrupt */ }
    }

    return { data: null, restoredFromBackup: false }
  })

  ipcMain.handle('catalogue:save', async (_, catalogue: Catalogue): Promise<void> => {
    const path = cataloguePath()
    const tmp = `${path}.${Date.now()}.tmp`
    await fs.mkdir(join(path, '..'), { recursive: true })
    // Compact JSON: pretty-printing a 20k-track catalogue on the main thread
    // roughly doubled the stringify time and file size.
    await fs.writeFile(tmp, JSON.stringify(catalogue), 'utf-8')
    await fs.rename(tmp, path)
  })

  ipcMain.handle('catalogue:listBackups', async (): Promise<{ slot: number; mtime: string; size: number }[]> => {
    const results: { slot: number; mtime: string; size: number }[] = []
    for (let i = 1; i <= BACKUP_COUNT; i++) {
      try {
        const stat = await fs.stat(backupPath(i))
        results.push({ slot: i, mtime: stat.mtime.toISOString(), size: stat.size })
      } catch { /* slot missing */ }
    }
    return results
  })

  ipcMain.handle('catalogue:restoreBackup', async (_, slot: number): Promise<Catalogue | null> => {
    try {
      const json = await fs.readFile(backupPath(slot), 'utf-8')
      return JSON.parse(json) as Catalogue
    } catch {
      return null
    }
  })

  // Dev-only: stash all catalogue + auth files so the app boots as a new user.
  // Call devRestoreLibrary to bring them back.
  ipcMain.handle('dev:resetLibrary', async (): Promise<void> => {
    const ud = app.getPath('userData')
    const files = [
      'catalogue.json',
      ...Array.from({ length: BACKUP_COUNT }, (_, i) => `catalogue.${i + 1}.json`),
      'auth.bin',
    ]
    await Promise.allSettled(
      files.map((f) => fs.rename(join(ud, f), join(ud, f + '.devbak')).catch(() => {}))
    )
  })

  ipcMain.handle('dev:restoreLibrary', async (): Promise<void> => {
    const ud = app.getPath('userData')
    const files = [
      'catalogue.json',
      ...Array.from({ length: BACKUP_COUNT }, (_, i) => `catalogue.${i + 1}.json`),
      'auth.bin',
    ]
    await Promise.allSettled(
      files.map((f) => fs.rename(join(ud, f + '.devbak'), join(ud, f)).catch(() => {}))
    )
  })
}
