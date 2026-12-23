import type { ReactNode } from 'react'
import { useDialog } from '../useDialog'

interface DialogProps {
  onClose: () => void
  /** Names the dialog for screen readers: its heading's id, or a label if it has none. */
  labelledBy?: string
  label?: string
  /** False while it must stay open, e.g. mid-export. */
  canClose?: boolean
  /** False when an outside click could lose work or skip a choice. */
  closeOnBackdrop?: boolean
  /** Panel size and layout. */
  className: string
  /** Stacking, position and shade of the backdrop. */
  backdropClassName?: string
  children: ReactNode
}

/**
 * Every modal in the app. Render it only while open: mounting traps focus and
 * takes over Escape, unmounting gives focus back (see useDialog).
 */
export function Dialog({
  onClose, labelledBy, label, canClose = true, closeOnBackdrop = true,
  className, backdropClassName = 'z-50 items-center bg-black/60', children,
}: DialogProps): JSX.Element {
  const { ref, dialogProps } = useDialog(true, onClose, canClose)
  return (
    <div
      className={`flex fixed inset-0 justify-center ${backdropClassName}`}
      // Mouse down, not click: a drag that starts in a text field and ends
      // outside the panel must not close the dialog.
      onMouseDown={(e) => { if (e.target === e.currentTarget && canClose && closeOnBackdrop) onClose() }}
    >
      <div
        ref={ref}
        {...dialogProps}
        tabIndex={-1}
        aria-labelledby={labelledBy}
        aria-label={label}
        className={`flex flex-col border shadow-2xl outline-none bg-surface-panel border-surface-border ${className}`}
      >
        {children}
      </div>
    </div>
  )
}

interface ConfirmAction {
  label: string
  onClick: () => void
  tone?: 'plain' | 'primary' | 'danger'
}

const TONES: Record<NonNullable<ConfirmAction['tone']>, string> = {
  plain: 'text-gray-300 border border-surface-border hover:bg-surface-hover',
  primary: 'font-medium text-white border border-transparent bg-accent hover:bg-accent-hover',
  danger: 'text-red-300 border border-red-400/60 hover:bg-red-400/10',
}

/** A short question with two or three answers. Escape and an outside click mean `onClose`. */
export function ConfirmDialog({ title, children, actions, onClose, width = 'w-80' }: {
  title: string
  children: ReactNode
  actions: ConfirmAction[]
  onClose: () => void
  width?: string
}): JSX.Element {
  return (
    <Dialog onClose={onClose} label={title} className={`gap-4 p-5 rounded-lg ${width}`} backdropClassName="z-[500] items-center bg-black/60">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold text-gray-100">{title}</h2>
        <p className="text-[12px] leading-relaxed text-gray-400">{children}</p>
      </div>
      <div className="flex gap-2 justify-end">
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            onClick={a.onClick}
            className={`px-3 py-1.5 text-[11px] rounded transition-colors ${TONES[a.tone ?? 'plain']}`}
          >
            {a.label}
          </button>
        ))}
      </div>
    </Dialog>
  )
}
