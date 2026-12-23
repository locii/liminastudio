import { useEffect, useState } from 'react'
import { AutosaveRestoreModal } from './mix/components/AutosaveRestoreModal'
import { parseAutosave } from './mix/lib/sessionFile'
import { openInMix } from './openInMix'

type Found = ReturnType<typeof parseAutosave> & { savedAt: string }

/** Offers back a mix that was never saved (crash, power loss). Checked once at
 *  launch, before this run's own autosaves begin. */
export function AutosaveRestore(): JSX.Element | null {
  const [found, setFound] = useState<Found | null>(null)

  useEffect(() => {
    window.electronAPI.checkAutosave()
      .then((r) => {
        if (!r) return
        const parsed = parseAutosave(r.json)
        if (parsed.session.clips.length > 0) setFound({ ...parsed, savedAt: r.savedAt })
      })
      .catch((e) => console.error('[autosave] could not be read', e))
  }, [])

  if (!found) return null

  // Restored work is still unsaved, so its autosave stays until the user saves.
  const restore = (): void => {
    openInMix(found.session, { filePath: found.sourceFilePath, dirty: true })
    setFound(null)
  }
  const discard = (): void => {
    window.electronAPI.clearAutosave(found.sourceFilePath ?? undefined).catch(console.error)
    setFound(null)
  }
  return <AutosaveRestoreModal savedAt={found.savedAt} onRestore={restore} onDiscard={discard} />
}
