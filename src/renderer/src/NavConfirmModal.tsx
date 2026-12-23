import { useUIStore } from './uiStore'
import { confirmPendingNav, cancelPendingNav } from './navigate'
import { ConfirmDialog } from './ui/Dialog'

/** Shown when navigating away from a view that's actively playing audio. */
export function NavConfirmModal(): JSX.Element | null {
  const open = useUIStore((s) => s.navConfirmOpen)
  if (!open) return null

  return (
    <ConfirmDialog
      title="Stop playback?"
      onClose={cancelPendingNav}
      actions={[
        { label: 'Stay here', onClick: cancelPendingNav },
        { label: 'Continue', tone: 'primary', onClick: confirmPendingNav },
      ]}
    >
      Leaving this view will stop what’s currently playing here. Continue?
    </ConfirmDialog>
  )
}
