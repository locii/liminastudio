import { useEffect, useRef, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { MfbMatch } from '../../types'
import { mfbTrackUrl } from '../../types'
import { syncLibraryToMfb } from '../../lib/syncLibrary'
import { CloseButton } from '../../../ui/CloseButton'
import { PreviewButton } from '../../../ui/PreviewButton'

/** A suggested match for a file, to listen to, apply or dismiss. Key it by file. */
export function PendingMatchBanner({ fileId, match }: { fileId: string; match: MfbMatch }): JSX.Element {
  const files = useLibraryStore((s) => s.files)
  const applyPendingMatch = useLibraryStore((s) => s.applyPendingMatch)
  const clearPendingMatch = useLibraryStore((s) => s.clearPendingMatch)
  const previewFileId = useLibraryStore((s) => s.previewFileId)
  const setPreview = useLibraryStore((s) => s.setPreview)
  const linkedFiles = files.filter((f) => f.mfbTrackId === match.id)
  const { playing, loading, togglePreview } = useOnlinePreview(match.id)

  return (
    <div className="mx-3 mt-3 mb-0 rounded border border-accent/30 bg-accent/8 p-2.5 flex flex-col gap-1.5 shrink-0">
      <div className="flex gap-2 justify-between items-center">
        <span className="text-[10px] text-accent uppercase tracking-wider font-medium">Pending Match</span>
        <CloseButton onClick={() => clearPendingMatch(fileId)} label="Dismiss pending match" size="w-3 h-3" />
      </div>
      <p className="text-[11px] text-gray-200 truncate">{match.title}</p>
      <p className="text-[10px] text-gray-300 truncate">
        {(match.artists ?? []).map((a) => a.name).join(', ')} · {match.album?.title}
      </p>
      {linkedFiles.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-gray-500">
            {linkedFiles.length} file{linkedFiles.length === 1 ? '' : 's'} already linked to this track
          </span>
          {linkedFiles.map((lf) => (
            <div key={lf.id} className="flex items-center gap-1.5 min-w-0">
              <PreviewButton
                playing={previewFileId === lf.id}
                onClick={() => (previewFileId === lf.id ? setPreview(null, []) : setPreview(lf.id, [lf.id]))}
                title="Preview linked file"
              />
              <span className="text-[10px] text-gray-400 truncate flex-1 min-w-0" title={lf.filePath}>{lf.fileName}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2 mt-0.5">
        <button
          type="button"
          onClick={() => { applyPendingMatch(fileId); syncLibraryToMfb() }}
          className="flex-1 py-1 text-[11px] rounded border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
        >
          Apply to Track
        </button>
        <PreviewButton playing={playing} onClick={() => void togglePreview()} disabled={loading} size="w-6 h-6" title="Preview track">
          {loading && (
            <svg className="w-2.5 h-2.5 animate-spin" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M6 1v2M6 9v2M1 6h2M9 6h2" strokeLinecap="round" />
            </svg>
          )}
        </PreviewButton>
        <button
          type="button"
          onClick={() => window.open(mfbTrackUrl(match.id, match.title))}
          title="View on Music for Breathwork"
          className="px-2.5 py-1 text-[11px] rounded border border-surface-border text-gray-400 hover:text-gray-200 hover:bg-surface-hover transition-colors"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 3H3.5A1.5 1.5 0 0 0 2 4.5v8A1.5 1.5 0 0 0 3.5 14h8A1.5 1.5 0 0 0 13 12.5V9M9.5 2H14v4.5M14 2L7.5 8.5" />
          </svg>
        </button>
      </div>
    </div>
  )
}

/** Plays a track's online preview. Stops when the banner goes away. */
function useOnlinePreview(trackId: number): { playing: boolean; loading: boolean; togglePreview: () => Promise<void> } {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const goneRef = useRef(false)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    goneRef.current = false
    return () => { goneRef.current = true; audioRef.current?.pause() }
  }, [])

  const togglePreview = async (): Promise<void> => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
      setPlaying(false)
      return
    }
    setLoading(true)
    try {
      const { preview_url } = await window.electronAPI.mfbGetTrack(trackId)
      if (!preview_url || goneRef.current) return
      const audio = new Audio(preview_url)
      audioRef.current = audio
      audio.addEventListener('ended', () => { audioRef.current = null; setPlaying(false) })
      await audio.play()
      window.dispatchEvent(new CustomEvent('app:audio-start', { detail: 'm4b-preview' }))
      setPlaying(true)
    } catch {
      audioRef.current = null // no preview, or it couldn't play
    } finally {
      setLoading(false)
    }
  }
  return { playing, loading, togglePreview }
}
