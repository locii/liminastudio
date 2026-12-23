/** Play triangle, or pause bars while playing. */
export function PlayPauseIcon({ playing, className = 'w-2.5 h-2.5' }: { playing: boolean; className?: string }): JSX.Element {
  return (
    <svg className={className} viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
      {playing
        ? <><rect x="1.5" y="1" width="2.5" height="8" rx="0.5" /><rect x="6" y="1" width="2.5" height="8" rx="0.5" /></>
        : <path d="M2 1.5l7 3.5-7 3.5V1.5z" />}
    </svg>
  )
}
