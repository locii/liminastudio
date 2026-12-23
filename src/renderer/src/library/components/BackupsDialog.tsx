import { useEffect, useState } from 'react'
import { useLibraryStore } from '../store/libraryStore'
import { CloseButton } from '../../ui/CloseButton'
import { Dialog } from '../../ui/Dialog'

/** Lists the library's automatic backups and restores one. */
export function BackupsDialog({ onClose }: { onClose: () => void }): JSX.Element {
  const [backups, setBackups] = useState<{ slot: number; mtime: string; size: number }[] | null>(null)
  const [restoringSlot, setRestoringSlot] = useState<number | null>(null)

  useEffect(() => { void window.electronAPI.listCatalogueBackups().then(setBackups) }, [])

  const restore = async (slot: number): Promise<void> => {
    setRestoringSlot(slot)
    try {
      const catalogue = await window.electronAPI.restoreCatalogueBackup(slot)
      if (!catalogue) return
      useLibraryStore.getState().loadCatalogue(catalogue)
      onClose()
    } finally {
      setRestoringSlot(null)
    }
  }

  return (
    <Dialog
      onClose={onClose}
      label="Restore from backup"
      className="gap-3 p-4 w-80 rounded-lg"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-gray-200 uppercase tracking-wider">Restore from Backup</span>
        <CloseButton onClick={onClose} />
      </div>
      {backups === null ? null : backups.length === 0 ? (
        <p className="text-[11px] text-gray-500 py-2 text-center">No backups found</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {backups.map((b) => {
            const d = new Date(b.mtime)
            const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
            const kb = (b.size / 1024).toFixed(0)
            return (
              <div key={b.slot} className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-surface-border bg-surface-hover">
                <div className="flex flex-col min-w-0">
                  <span className="text-[11px] text-gray-300">{label}</span>
                  <span className="text-[10px] text-gray-500">{kb} KB · backup {b.slot}</span>
                </div>
                <button
                  type="button"
                  disabled={restoringSlot === b.slot}
                  onClick={() => restore(b.slot)}
                  className="shrink-0 px-2.5 py-1 text-[10px] rounded border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors disabled:opacity-40"
                >
                  {restoringSlot === b.slot ? 'Restoring…' : 'Restore'}
                </button>
              </div>
            )
          })}
        </div>
      )}
      <p className="text-[10px] text-gray-500 leading-relaxed">
        Backups are created automatically each time the app starts with saved data.
      </p>
    </Dialog>
  )
}
