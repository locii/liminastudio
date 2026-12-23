import { PlayPauseIcon } from '../../ui/PlayPauseIcon'

interface Props {
  albumImageUrl?: string | null
  isPreviewing: boolean
  canPreview?: boolean
  onToggle: () => void
}

/** Album art in a track row, with a preview button that appears on hover. */
export function TrackThumb({ albumImageUrl, isPreviewing, canPreview = true, onToggle }: Props): JSX.Element {
  const look = albumImageUrl
    ? `text-white ${isPreviewing ? '' : 'opacity-0 group-hover:opacity-100'}`
    : isPreviewing
      ? 'rounded-full border border-accent text-accent'
      : 'rounded-full border border-gray-600 text-gray-500 hover:border-accent hover:text-accent opacity-0 group-hover:opacity-100'
  return (
    <div className="relative w-5 h-5 overflow-hidden rounded shrink-0">
      {albumImageUrl && (
        <img src={albumImageUrl} alt="" className={`absolute inset-0 object-cover w-full h-full transition-opacity ${isPreviewing ? 'opacity-60' : 'group-hover:opacity-60'}`} />
      )}
      {canPreview && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onToggle() }}
          title={isPreviewing ? 'Stop preview' : 'Preview'}
          aria-label={isPreviewing ? 'Stop preview' : 'Preview'}
          className={`absolute inset-0 flex items-center justify-center transition-all ${look}`}
        >
          <PlayPauseIcon playing={isPreviewing} />
        </button>
      )}
    </div>
  )
}
