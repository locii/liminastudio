import { PlayPauseIcon } from './PlayPauseIcon'

/** Small round button that plays or stops a track preview. */
export function PreviewButton({ playing, onClick, size = 'w-4 h-4', disabled, title, children }: {
  playing: boolean
  onClick: () => void
  size?: string
  disabled?: boolean
  title?: string
  /** Shown instead of the play icon, e.g. a spinner. */
  children?: React.ReactNode
}): JSX.Element {
  const label = playing ? 'Stop preview' : title ?? 'Preview'
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick() }}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`shrink-0 ${size} flex items-center justify-center rounded-full border transition-colors disabled:opacity-40 ${
        playing ? 'border-accent text-accent' : 'text-gray-500 border-gray-600 hover:border-accent hover:text-accent'
      }`}
    >
      {children ?? <PlayPauseIcon playing={playing} />}
    </button>
  )
}
