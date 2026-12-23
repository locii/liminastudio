interface Props {
  onClick: () => void
  disabled?: boolean
  label?: string
  /** Icon size, e.g. "w-4 h-4". */
  size?: string
  className?: string
}

/** The × in the corner of dialogs and panels. */
export function CloseButton({ onClick, disabled, label = 'Close', size = 'w-3.5 h-3.5', className = '' }: Props): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`shrink-0 text-gray-500 transition-colors hover:text-gray-300 disabled:opacity-30 ${className}`}
    >
      <svg className={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <path d="M2 2l8 8M10 2l-8 8" />
      </svg>
    </button>
  )
}
