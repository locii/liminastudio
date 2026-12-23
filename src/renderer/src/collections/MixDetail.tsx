import { useEffect, useMemo, useState } from 'react'
import { useLibraryStore } from '../library/store/libraryStore'
import { TrackThumb } from '../library/components/TrackThumb'
import { useUIStore } from '../uiStore'
import { requestOpen } from '../openGuard'
import { requestNavigate } from '../navigate'
import { formatClock, formatSeconds } from '../ui/format'
import { OpenInMixBtn } from './OpenInMixBtn'

interface LiminaClip {
  id: string
  filePath: string
  fileName: string
  startTime: number
  duration: number
  trimStart: number
  trimEnd: number
  fadeIn: number
  fadeOut: number
  mfbTrackTitle?: string | null
  mfbArtist?: string | null
  mfbAlbumImageUrl?: string | null
}

/** A saved mix file: its clips in playing order. */
export function MixDetail({
  filePath, opening, onOpen, onCancelOpen,
}: {
  filePath: string
  opening: boolean
  onOpen: () => void
  onCancelOpen: () => void
}): JSX.Element {
  const name = filePath.split('/').pop()?.replace(/\.limina$/, '') ?? filePath
  const dir = filePath.split('/').slice(0, -1).join('/')
  const files = useLibraryStore((s) => s.files)
  const previewFileId = useLibraryStore((s) => s.previewFileId)
  const setPreview = useLibraryStore((s) => s.setPreview)

  const setSurface = useUIStore((s) => s.setSurface)
  const enterMixMode = useLibraryStore((s) => s.enterMixMode)
  const clearQueue = useLibraryStore((s) => s.clearQueue)
  const addQueueTrack = useLibraryStore((s) => s.addQueueTrack)

  const [clips, setClips] = useState<LiminaClip[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setClips([])
    setLoading(true)
    window.electronAPI.openRecentSession(filePath)
      .then((result) => {
        if (!result) return
        const data = JSON.parse(result.json) as { clips?: LiminaClip[] }
        const sorted = (data.clips ?? []).slice().sort((a, b) => a.startTime - b.startTime)
        setClips(sorted)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [filePath])

  // Match clips to library files by path for preview support
  const fileByPath = useMemo(() => new Map(files.map((f) => [f.filePath, f])), [files])
  const previewQueue = useMemo(() =>
    clips.map((c) => fileByPath.get(c.filePath)?.id).filter((id): id is string => id != null),
    [clips, fileByPath])

  const effectiveDuration = (c: LiminaClip): number => c.duration - c.trimStart - c.trimEnd

  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b shrink-0 border-surface-border bg-surface-panel">
        <div className="flex flex-col flex-1 min-w-0">
          <h2 className="text-[12px] font-semibold text-gray-200 truncate">{name}</h2>
          <div className="flex items-center gap-3 mt-0.5">
            {loading
              ? <span className="text-[10px] text-gray-500">Loading…</span>
              : <span className="text-[10px] text-gray-500 tabular-nums">{clips.length} clip{clips.length !== 1 ? 's' : ''}</span>}
            <span className="text-[10px] text-gray-500 truncate">{dir}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={() => window.electronAPI.showInFolder(filePath)}
            className="px-2.5 py-1 text-[10px] text-gray-300 border border-surface-border rounded hover:border-accent/50 hover:text-white transition-colors">
            Show in Folder
          </button>
          <button
            type="button"
            disabled={clips.length === 0 || previewQueue.length === 0}
            onClick={() => {
              requestNavigate(() => {
                requestOpen('session', () => {
                  clearQueue()
                  previewQueue.forEach((id) => addQueueTrack(id))
                  enterMixMode()
                  setSurface('library')
                })
              }, 'session')
            }}
            className="px-2.5 py-1 text-[10px] text-gray-300 border border-surface-border rounded hover:border-accent/50 hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            Open in Session
          </button>
          <OpenInMixBtn opening={opening} onOpen={onOpen} onCancel={onCancelOpen} />
        </div>
      </div>

      {/* Column headers */}
      <div className="flex items-center gap-2 px-3 h-7 border-b shrink-0 border-surface-border bg-surface-panel text-[10px] uppercase tracking-wider text-gray-500 select-none">
        <span className="w-12 text-right shrink-0">Start</span>
        <span className="w-5 shrink-0" />
        <span className="flex-1 min-w-0">Track</span>
        <span className="w-12 text-right shrink-0">Length</span>
      </div>

      {/* Clip rows */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-10">
            <svg className="w-4 h-4 text-gray-500 animate-spin" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M6 1v2M6 9v2M1 6h2M9 6h2" strokeLinecap="round" /></svg>
          </div>
        ) : clips.length === 0 ? (
          <p className="px-4 py-6 text-[11px] text-gray-500 text-center">No clips found.</p>
        ) : clips.map((c, i) => {
          const libFile = fileByPath.get(c.filePath)
          const isPreviewing = libFile != null && previewFileId === libFile.id
          const title = c.mfbTrackTitle || c.fileName
          const artist = c.mfbArtist
          const dur = effectiveDuration(c)
          return (
            <div key={c.id ?? i}
              className="flex items-center gap-2 px-3 transition-colors border-b group border-surface-border/50 hover:bg-surface-hover"
              style={{ minHeight: 44 }}>
              {/* Timeline start position */}
              <span className="w-12 text-right font-mono text-[10px] text-gray-500 tabular-nums shrink-0">
                {formatClock(c.startTime)}
              </span>
              <TrackThumb
                albumImageUrl={c.mfbAlbumImageUrl}
                isPreviewing={isPreviewing}
                canPreview={libFile != null}
                onToggle={() => {
                  if (isPreviewing) setPreview(null, [])
                  else if (libFile) setPreview(libFile.id, previewQueue)
                }}
              />
              <div className="flex flex-col flex-1 min-w-0 py-1.5">
                <span className="text-[11px] text-gray-200 truncate leading-tight">{title}</span>
                <span className="flex items-center gap-2 text-[10px] text-gray-500 leading-tight mt-0.5">
                  {artist && <span className="truncate">{artist}</span>}
                  {c.fadeIn > 0 && (
                    <span className="flex items-center gap-0.5 text-accent/70 shrink-0">
                      <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M1 8V9 M3.5 6V9 M6 3.5V9 M8.5 1V9" /></svg>
                      {formatSeconds(c.fadeIn)} in
                    </span>
                  )}
                  {c.fadeOut > 0 && (
                    <span className="flex items-center gap-0.5 text-accent/70 shrink-0">
                      <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M1 1V9 M3.5 3.5V9 M6 6V9 M8.5 8V9" /></svg>
                      {formatSeconds(c.fadeOut)} out
                    </span>
                  )}
                </span>
              </div>
              <span className="w-12 text-right text-[10px] text-gray-500 tabular-nums shrink-0">
                {formatSeconds(dur)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
