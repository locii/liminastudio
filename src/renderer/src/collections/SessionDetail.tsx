import { useCallback, useMemo, useState } from 'react'
import { useLibraryStore } from '../library/store/libraryStore'
import type { MixSession } from '../library/store/libraryStore'
import { TrackThumb } from '../library/components/TrackThumb'
import { formatClock, formatFade, formatMinutes, formatSeconds } from '../ui/format'
import { sessionToText } from './sessionText'
import { OpenInMixBtn } from './OpenInMixBtn'

/** A recorded session: what played, when, and the edits made along the way. */
export function SessionDetail({
  session, opening, onLoadPlay, onOpenInMix, onDelete, onCancelOpen,
}: {
  session: MixSession
  opening: boolean
  onLoadPlay: () => void
  onOpenInMix: () => void
  onDelete: () => void
  onCancelOpen: () => void
}): JSX.Element {
  const files = useLibraryStore((s) => s.files)
  const previewFileId = useLibraryStore((s) => s.previewFileId)
  const setPreview = useLibraryStore((s) => s.setPreview)
  const saveSessionAsTemplate = useLibraryStore((s) => s.saveSessionAsTemplate)
  const selectFile = useLibraryStore((s) => s.selectFile)
  const selectedFileId = useLibraryStore((s) => s.selectedFileId)
  const fileById = useMemo(() => new Map(files.map((f) => [f.id, f])), [files])

  const [copied, setCopied] = useState(false)
  const [naming, setNaming] = useState(false)
  const [templateName, setTemplateName] = useState('')

  const copyTracklist = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(sessionToText(session))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* ignore */ }
  }, [session])

  const previewQueue = useMemo(() =>
    session.played.map((p) => p.fileId).filter((id) => fileById.has(id)),
    [session.played, fileById])

  type Row =
    | { atMs: number; kind: 'track'; fileId: string; title: string; artist: string; fadeInMs: number; startMs: number; playedMs: number; ended: string | null }
    | { atMs: number; kind: 'edit'; summary: string }

  const timeline = useMemo((): Row[] => {
    const rows: Row[] = [
      ...session.played.map((p): Row => ({
        atMs: p.atMs, kind: 'track', fileId: p.fileId, title: p.title, artist: p.artist,
        fadeInMs: p.fadeInMs ?? 0, startMs: p.startMs ?? 0, playedMs: p.playedMs, ended: p.ended,
      })),
      ...session.edits.map((e): Row => ({ atMs: e.atMs, kind: 'edit', summary: e.summary })),
    ]
    return rows.sort((a, b) => a.atMs - b.atMs)
  }, [session])

  return (
    <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b shrink-0 border-surface-border bg-surface-panel">
        <div className="flex flex-col flex-1 min-w-0">
          <h2 className="text-[12px] font-semibold text-gray-200 truncate">{session.name}</h2>
          <div className="flex items-center gap-3 mt-0.5">
            <span className="text-[10px] text-gray-500 tabular-nums">
              {new Date(session.startedAt).toLocaleDateString()} · {formatMinutes(session.durationMs)} · {session.played.length} tracks
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={onLoadPlay} disabled={session.played.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] text-accent border border-accent/40 bg-accent/10 rounded hover:bg-accent/20 transition-colors disabled:opacity-40">
            <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="currentColor"><path d="M2 1.5l7 3.5-7 3.5V1.5z" /></svg>
            Load &amp; play
          </button>
          <OpenInMixBtn opening={opening} disabled={session.played.length === 0} onOpen={onOpenInMix} onCancel={onCancelOpen} />
          <button type="button" onClick={copyTracklist}
            className="px-2.5 py-1 text-[10px] text-gray-300 border border-surface-border rounded hover:border-accent/50 hover:text-white transition-colors">
            {copied ? 'Copied ✓' : 'Export tracklist'}
          </button>
          {naming ? (
            <span className="flex items-center gap-1">
              <input autoFocus value={templateName} onChange={(e) => setTemplateName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && templateName.trim()) { saveSessionAsTemplate(session.id, templateName.trim()); setNaming(false) } else if (e.key === 'Escape') setNaming(false) }}
                placeholder="Template name…"
                className="w-28 bg-surface-hover border border-surface-border rounded px-1.5 py-1 text-[10px] text-gray-200 placeholder-gray-600 outline-none focus:border-accent/50" />
              <button type="button" onMouseDown={(e) => { e.preventDefault(); if (templateName.trim()) { saveSessionAsTemplate(session.id, templateName.trim()); setNaming(false) } }}
                className="text-[10px] text-accent hover:text-accent/80 transition-colors">Save</button>
            </span>
          ) : (
            <button type="button" onClick={() => { setNaming(true); setTemplateName(`${session.name} (template)`) }}
              className="px-2.5 py-1 text-[10px] text-gray-300 border border-surface-border rounded hover:border-accent/50 hover:text-white transition-colors">
              Save as template
            </button>
          )}
          <button type="button" title="Delete session" aria-label="Delete session"
            onClick={async () => {
              if (await window.electronAPI.confirm({ message: `Delete the recorded session "${session.name}"?`, detail: "This can't be undone." })) onDelete()
            }}
            className="ml-1 text-gray-500 transition-colors hover:text-red-400">
            <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M2 3h8M4.5 3V2h3v1M4 3v6M6 3v6M8 3v6M3 3l.5 7h5l.5-7" /></svg>
          </button>
        </div>
      </div>

      {/* Column headers */}
      <div className="flex items-center gap-2 px-3 h-7 border-b shrink-0 border-surface-border bg-surface-panel text-[10px] uppercase tracking-wider text-gray-500 select-none">
        <span className="w-12 text-right shrink-0">Time</span>
        <span className="w-5 shrink-0" />
        <span className="flex-1 min-w-0">Track</span>
        <span className="text-right w-14 shrink-0">Played</span>
      </div>

      {/* Rows */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {timeline.length === 0 ? (
          <p className="px-4 py-6 text-[11px] text-gray-500 text-center">Nothing captured in this session.</p>
        ) : timeline.map((r, i) => {
          if (r.kind === 'edit') {
            return (
              <div key={i} className="flex items-center gap-2 px-3 py-1.5 border-b border-surface-border/30">
                <span className="w-12 text-right font-mono text-[10px] text-gray-500 tabular-nums shrink-0">{formatClock(r.atMs / 1000)}</span>
                <span className="w-5 shrink-0" />
                <span className="flex-1 min-w-0 text-[10px] text-gray-500 italic truncate">· {r.summary}</span>
              </div>
            )
          }
          const f = fileById.get(r.fileId)
          const isPreviewing = f != null && previewFileId === f.id
          return (
            <div key={i}
              onClick={() => { if (f) selectFile(f.id) }}
              className={`flex items-center gap-2 px-3 transition-colors border-b group cursor-pointer border-surface-border/50 hover:bg-surface-hover ${f && selectedFileId === f.id ? 'bg-surface-hover' : ''}`}
              style={{ minHeight: 44 }}>
              {/* Timeline marker */}
              <span className="w-12 text-right font-mono text-[10px] text-gray-500 tabular-nums shrink-0">{formatClock(r.atMs / 1000)}</span>
              <TrackThumb
                albumImageUrl={f?.albumImageUrl}
                isPreviewing={isPreviewing}
                canPreview={f != null}
                onToggle={() => {
                  if (isPreviewing) setPreview(null, [])
                  else if (f) setPreview(f.id, previewQueue)
                }}
              />
              <div className="flex flex-col flex-1 min-w-0 py-1.5">
                <span className="text-[11px] text-gray-200 truncate leading-tight">{r.title}</span>
                <span className="flex items-center gap-2 text-[10px] text-gray-500 leading-tight mt-0.5">
                  {r.artist && <span className="truncate">{r.artist}</span>}
                  {r.fadeInMs > 0 && (
                    <span className="flex items-center gap-0.5 text-accent/70 shrink-0">
                      <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M1 8V9 M3.5 6V9 M6 3.5V9 M8.5 1V9" /></svg>
                      {formatFade(r.fadeInMs)} xfade
                    </span>
                  )}
                  {r.ended === 'skip' && <span className="text-gray-500 shrink-0">skipped</span>}
                </span>
              </div>
              <span className="w-14 text-right text-[10px] text-gray-500 tabular-nums shrink-0">
                {r.playedMs > 0 ? formatSeconds(r.playedMs / 1000) : '—'}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
