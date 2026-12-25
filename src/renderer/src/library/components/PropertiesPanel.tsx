import { useEffect, useState } from 'react'
import { useLibraryStore } from '../store/libraryStore'
import { fetchAndApplyTrack } from '../lib/fetchTrack'
import { PRO_LIBRARY_MESSAGE } from '../../proRequired'
import { LockIcon } from './session/ProUpsell'
import { formatDuration, formatFileSize } from '../../ui/format'
import { WaveformPreview } from './WaveformPreview'
import { TrackLookup } from './TrackLookup'
import { MixCueEditorModal } from './MixCueEditorModal'
import { SpotifyImportModal } from './SpotifyImportModal'
import { AudioFeatures } from './track/AudioFeatures'
import { CueSummary, hasCuePoints } from './track/CueSummary'
import { DuplicatesSection } from './track/DuplicatesSection'
import { FolderLayoutSection } from './track/FolderLayoutSection'
import { PendingMatchBanner } from './track/PendingMatchBanner'
import { RereadTagsButton } from './track/RereadTagsButton'
import { EditableRow, Row, SectionHeader, TagInput } from './track/rows'
import { TrackHeader } from './track/TrackHeader'

/** Everything about the selected file: details, tags, cue points and matches. */
export function PropertiesPanel(): JSX.Element {
  const files = useLibraryStore((s) => s.files)
  const selectedFileId = useLibraryStore((s) => s.selectedFileId)
  const updateFile = useLibraryStore((s) => s.updateFile)
  const rereadFileTags = useLibraryStore((s) => s.rereadFileTags)
  const pendingMatches = useLibraryStore((s) => s.pendingMatches)
  const userAccount = useLibraryStore((s) => s.userAccount)
  const selectedPlaylistDetail = useLibraryStore((s) => s.selectedPlaylistDetail)

  const [sections, setSections] = useState({
    info: true,
    folderLayout: true,
    tags: true,
    audioFeatures: true,
    buy: true,
    duplicates: true,
    notes: true,
    mixCues: false,
  })
  function toggleSection(key: keyof typeof sections): void {
    setSections((s) => ({ ...s, [key]: !s[key] }))
  }

  const [showMixCueEditor, setShowMixCueEditor] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)

  // Confirms an action for a few seconds: the Library has no toasts.
  const [notice, setNotice] = useState<{ message: string } | null>(null)
  const showNotice = (message: string): void => setNotice({ message })
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), notice.message === PRO_LIBRARY_MESSAGE ? 7000 : 3000)
    return () => clearTimeout(t)
  }, [notice])

  const file = files.find((f) => f.id === selectedFileId)
  const albumImageUrl = file?.albumImageUrl
    ?? (file?.mfbTrackId != null
      ? selectedPlaylistDetail?.segments.flatMap((s) => s.tracks).find((t) => t.id === file.mfbTrackId)?.album_image_url
      : undefined)
  const pendingMatch = file ? pendingMatches[file.id] : undefined
  const duplicates = file?.mfbTrackId !== null && file?.mfbTrackId !== undefined
    ? files.filter((f) => f.id !== file.id && f.mfbTrackId === file.mfbTrackId)
    : []

  if (!file) {
    return (
      <div className="flex justify-center items-center border-l shrink-0">
        <p className="text-[11px] text-gray-400 text-center px-4">
          Select a file to see its properties
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col w-full h-full border-l border-surface-border bg-surface-panel">

      {pendingMatch && <PendingMatchBanner key={file.id} fileId={file.id} match={pendingMatch} />}

      <TrackHeader key={`header-${file.id}`} file={file} albumImageUrl={albumImageUrl} onImport={() => setShowImportModal(true)} onNotice={showNotice} />

      {notice && (
        <div role="status" className="mx-3 mt-2 px-2.5 py-1.5 rounded border border-accent/30 bg-accent/8 flex items-center gap-1.5 shrink-0">
          {notice.message === PRO_LIBRARY_MESSAGE ? <LockIcon /> : (
            <svg className="w-3 h-3 text-accent shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 6l3 3 5-5" />
            </svg>
          )}
          <span className="text-[10px] text-accent">{notice.message}</span>
        </div>
      )}

      {/* Waveform */}
      <div className="shrink-0">
        <WaveformPreview
          key={file.id}
          fileId={file.id}
          filePath={file.filePath}
          duration={file.duration}
          peaks={file.peaks}
          sampleRate={file.sampleRate}
          clipStartMs={file.clipStartMs}
          clipEndMs={file.clipEndMs}
          introEndMs={file.introEndMs}
          outroStartMs={file.outroStartMs}
          onSetCuePoints={userAccount ? () => setShowMixCueEditor(true) : undefined}
        />
      </div>

      <CueSummary file={file} onEdit={() => setShowMixCueEditor(true)} />

      {/* Scrollable metadata */}
      <div className="overflow-y-auto flex-1">

      {file.trackTitle && (
        <div className="flex gap-2 justify-between items-baseline px-3 py-2 border-b border-surface-border">
          <span className="text-[10px] text-gray-400 uppercase tracking-wider shrink-0">File</span>
          <span className="text-[11px] text-gray-300 truncate" title={file.fileName}>{file.fileName}</span>
        </div>
      )}

      {/* Metadata */}
      <div className="flex flex-col gap-2 p-3 border-b border-surface-border">
        <SectionHeader label="Info" open={sections.info} onToggle={() => toggleSection('info')} />
        {sections.info && (
          <div className="flex flex-col gap-2 mt-1">
            <EditableRow label="Artist" value={file.artist} onSave={(v) => updateFile(file.id, { artist: v })} />
            <EditableRow label="Album" value={file.album} onSave={(v) => updateFile(file.id, { album: v })} />
            <Row label="Duration" value={formatDuration(file.duration)} />
            <Row label="Format" value={file.format.toUpperCase()} />
            <Row label="Sample rate" value={`${(file.sampleRate / 1000).toFixed(1)} kHz`} />
            <Row label="Channels" value={file.channels === 2 ? 'Stereo' : file.channels === 1 ? 'Mono' : String(file.channels)} />
            <Row label="File size" value={formatFileSize(file.fileSize)} />
            <RereadTagsButton onReread={() => rereadFileTags(file.id)} />
          </div>
        )}
      </div>

      <FolderLayoutSection file={file} open={sections.folderLayout} onToggle={() => toggleSection('folderLayout')} />

      {/* Tags */}
      <div className="flex flex-col gap-2 p-3 border-b border-surface-border">
        <SectionHeader label="Tags" open={sections.tags} onToggle={() => toggleSection('tags')} />
        {sections.tags && (
          <div className="flex flex-wrap gap-1 mt-1">
            {(file.tags ?? []).map((tag) => (
              <span
                key={tag}
                className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded bg-surface-hover border border-surface-border text-gray-200"
              >
                {tag}
                <button
                  onClick={() => updateFile(file.id, {
                    tags: file.tags.filter((t) => t !== tag),
                    mfbTags: file.mfbTags?.filter((t) => t !== tag),
                  })}
                  title={`Remove tag "${tag}"`}
                  className="text-gray-500 hover:text-gray-300"
                >×</button>
              </span>
            ))}
            <TagInput onAdd={(tag) => {
              if (!file.tags.includes(tag)) updateFile(file.id, { tags: [...file.tags, tag] })
            }} />
          </div>
        )}
      </div>

      {/* Audio features */}
      {file.audioFeatures && (
        <div className="flex flex-col gap-2 p-3 border-b border-surface-border">
          <SectionHeader label="Audio Features" open={sections.audioFeatures} onToggle={() => toggleSection('audioFeatures')} />
          {sections.audioFeatures && <AudioFeatures file={file} />}
        </div>
      )}

      {(file.bandcampUrl || file.beatportUrl) && (
        <div className="flex flex-col gap-2 p-3 border-b border-surface-border">
          <SectionHeader label="Buy" open={sections.buy} onToggle={() => toggleSection('buy')} />
          {sections.buy && (
            <div className="flex gap-2 mt-1">
              {file.bandcampUrl && (
                <button
                  type="button"
                  onClick={() => window.open(file.bandcampUrl!)}
                  className="px-2.5 py-1 text-[10px] rounded border border-surface-border text-gray-400 hover:text-gray-200 hover:border-gray-500 transition-colors"
                >
                  Bandcamp
                </button>
              )}
              {file.beatportUrl && (
                <button
                  type="button"
                  onClick={() => window.open(file.beatportUrl!)}
                  className="px-2.5 py-1 text-[10px] rounded border border-surface-border text-gray-400 hover:text-gray-200 hover:border-gray-500 transition-colors"
                >
                  Beatport
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <DuplicatesSection file={file} duplicates={duplicates} open={sections.duplicates} onToggle={() => toggleSection('duplicates')} />

      {/* Lookup track data from musicforbreathwork.com */}
      <TrackLookup
        key={file.id}
        fileId={file.id}
        fileName={file.fileName}
        artist={file.artist}
        folderArtist={file.artistPathGuess}
        folderAlbum={file.albumPathGuess}
        alreadyMatched={file.mfbTrackId !== null && file.mfbTrackId !== undefined}
      />

      {/* Notes */}
      <div className="flex flex-col gap-2 p-3 border-b border-surface-border">
        <SectionHeader label="Notes" open={sections.notes} onToggle={() => toggleSection('notes')} />
        {sections.notes && (
          <textarea
            value={file.notes}
            onChange={(e) => updateFile(file.id, { notes: e.target.value })}
            placeholder="Add notes…"
            rows={4}
            className="w-full text-[11px] text-gray-200 bg-surface-hover border border-surface-border rounded px-2 py-1.5 resize-none outline-none focus:border-accent/50 placeholder-gray-700 leading-relaxed mt-1"
          />
        )}
      </div>

      {/* Mix Cues — requires MFB login */}
      {userAccount && (
        <div className="flex flex-col gap-2 p-3">
          <SectionHeader label="Mix Cues" open={sections.mixCues} onToggle={() => toggleSection('mixCues')} />
          {sections.mixCues && (
            <div className="flex flex-col gap-2 mt-2">
              <button
                type="button"
                onClick={() => setShowMixCueEditor(true)}
                className="w-full py-1.5 text-[11px] rounded border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
              >
                Set Cue Points
              </button>

              {hasCuePoints(file) && (
                <button
                  type="button"
                  onClick={() => updateFile(file.id, {
                    introEndMs: null, outroStartMs: null, fadeInCurve: 0, fadeOutCurve: 0,
                    clipStartMs: null, clipEndMs: null,
                  })}
                  className="w-full py-1 text-[10px] text-gray-500 hover:text-gray-300 border border-surface-border rounded transition-colors"
                >
                  Reset all cue points
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {showMixCueEditor && (
        <MixCueEditorModal
          file={file}
          onSave={(updates) => updateFile(file.id, updates)}
          onClose={() => setShowMixCueEditor(false)}
        />
      )}

      {showImportModal && (
        <SpotifyImportModal
          fileName={file.fileName}
          artist={file.artist}
          folderArtist={file.artistPathGuess}
          duration={file.duration}
          onImported={async (trackId) => {
            const ok = await fetchAndApplyTrack(file.id, trackId)
            window.electronAPI.mfbClearCatalogue()
            if (ok) showNotice('Track data updated from Music for Breathwork')
          }}
          onClose={() => setShowImportModal(false)}
        />
      )}

      </div>{/* end scrollable metadata */}
    </div>
  )
}
