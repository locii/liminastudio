import { useUIStore } from './uiStore'
import { saveThenOpen, replaceAndOpen, cancelOpen } from './openGuard'
import { ConfirmDialog } from './ui/Dialog'

/** Save / Replace / Cancel prompt shown when an "Open in…" would overwrite the
 *  existing contents of a Mix or Session. */
export function OverwriteModal(): JSX.Element | null {
  const target = useUIStore((s) => s.overwritePrompt)
  if (!target) return null

  const label = target === 'mix' ? 'Mix' : 'Session'

  return (
    <ConfirmDialog
      title={`Replace current ${label}?`}
      width="w-96"
      onClose={cancelOpen}
      actions={[
        { label: 'Cancel', onClick: cancelOpen },
        { label: 'Save first', onClick: saveThenOpen },
        { label: 'Replace', tone: 'primary', onClick: replaceAndOpen },
      ]}
    >
      Your {label} already has content. Save it first, replace it, or cancel.
    </ConfirmDialog>
  )
}
