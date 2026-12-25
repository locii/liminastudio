import { useEffect, useRef, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import type { LibraryFile } from '../../types'
import { mfbTrackUrl } from '../../types'
import { fetchAndApplyTrack } from '../../lib/fetchTrack'
import { PRO_LIBRARY_MESSAGE, isProRequired } from '../../../proRequired'
import { syncLibraryToMfb } from '../../lib/syncLibrary'
import { CloseButton } from '../../../ui/CloseButton'

interface Props {
  file: LibraryFile
  albumImageUrl: string | null | undefined
  /** Find this track on Music for Breathwork, or add it. */
  onImport: () => void
  /** Reports something that worked. */
  onNotice: (message: string) => void
}

/** Name of the track, with its actions menu. Key it by file, so a pending confirmation can't carry over. */
export function TrackHeader({ file, albumImageUrl, onImport, onNotice }: Props): JSX.Element {
  const signedIn = useLibraryStore((s) => s.userAccount !== null)
  const { selectFile, removeFile, unlinkMfb } = useLibraryStore.getState()
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirming, setConfirming] = useState<'remove' | 'unlink' | null>(null)
  const [refetching, setRefetching] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: MouseEvent): void => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [menuOpen])

  // An unanswered confirmation goes away by itself.
  useEffect(() => {
    if (!confirming) return
    const t = setTimeout(() => setConfirming(null), 5000)
    return () => clearTimeout(t)
  }, [confirming])

  const refetch = async (trackId: number): Promise<void> => {
    setRefetching(true)
    try {
      if (await fetchAndApplyTrack(file.id, trackId)) onNotice('Track data updated from Music for Breathwork')
    } catch (err) {
      // Offline or signed out: keep what we have.
      if (isProRequired(err)) onNotice(PRO_LIBRARY_MESSAGE)
    } finally {
      setRefetching(false)
    }
  }

  const item = (label: string, icon: JSX.Element, action: () => void, { danger = false, disabled = false } = {}): JSX.Element => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => { setMenuOpen(false); action() }}
      className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-surface-hover transition-colors disabled:opacity-40 ${danger ? 'text-red-400' : 'text-gray-300'}`}
    >
      <svg className={`w-3.5 h-3.5 shrink-0 ${danger ? '' : 'text-gray-500'} ${disabled ? 'animate-spin' : ''}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {icon}
      </svg>
      {label}
    </button>
  )
  const trackId = file.mfbTrackId

  return (
    <div className="flex gap-4 items-center px-3 py-2 min-w-0 border-b border-surface-border shrink-0">
      {albumImageUrl && <img src={albumImageUrl} alt="" className="object-cover w-8 h-8 rounded shrink-0" />}
      <p className="text-[11px] text-gray-200 font-medium truncate flex-1 min-w-0" title={file.filePath}>
        {file.trackTitle || file.fileName}
      </p>

      {confirming === 'remove' && (
        <Confirm question="Remove?" yesClass="text-red-400 hover:text-red-300 hover:bg-red-500/15" onYes={() => removeFile(file.id)} onNo={() => setConfirming(null)} />
      )}
      {confirming === 'unlink' && (
        <Confirm
          question="Unlink?"
          yesClass="text-orange-400 hover:text-orange-300 hover:bg-orange-500/15"
          onYes={() => { unlinkMfb(file.id); setConfirming(null); syncLibraryToMfb() }}
          onNo={() => setConfirming(null)}
        />
      )}

      {!confirming && (
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            title="More actions"
            aria-expanded={menuOpen}
            className={`flex justify-center items-center w-6 h-6 rounded transition-colors hover:text-gray-300 hover:bg-surface-hover ${menuOpen ? 'text-gray-300 bg-surface-hover' : 'text-gray-500'}`}
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor">
              <circle cx="3" cy="8" r="1.25" /><circle cx="8" cy="8" r="1.25" /><circle cx="13" cy="8" r="1.25" />
            </svg>
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 z-50 min-w-[176px] bg-surface-panel border border-surface-border rounded-lg shadow-xl py-1 text-[11px]">
              {item('Copy file', ICONS.copy, () => void window.electronAPI.copyFile(file.filePath).then(() => onNotice('File copied to clipboard')))}
              {trackId == null && signedIn && file.duration > 0 && item('Find or add on Music for Breathwork…', ICONS.cloud, onImport)}
              {trackId != null && (
                <>
                  {signedIn && item('Re-fetch from MFB', ICONS.refetch, () => void refetch(trackId), { disabled: refetching })}
                  {item('View on MFB', ICONS.external, () => window.open(mfbTrackUrl(trackId, file.trackTitle || String(trackId))))}
                  <div className="my-1 border-t border-surface-border" />
                  {item('Unlink MFB match', ICONS.unlink, () => setConfirming('unlink'), { danger: true })}
                </>
              )}
              <div className="my-1 border-t border-surface-border" />
              {item('Remove from library', ICONS.remove, () => setConfirming('remove'), { danger: true })}
            </div>
          )}
        </div>
      )}

      <CloseButton onClick={() => selectFile(null)} label="Close panel" size="w-3 h-3" />
    </div>
  )
}

function Confirm({ question, yesClass, onYes, onNo }: { question: string; yesClass: string; onYes: () => void; onNo: () => void }): JSX.Element {
  return (
    <div className="flex items-center gap-0.5 shrink-0">
      <span className={`text-[10px] mr-0.5 ${yesClass.split(' ')[0]}`}>{question}</span>
      <button type="button" onClick={onYes} className={`px-1.5 h-5 text-[10px] font-medium rounded transition-colors ${yesClass}`}>Yes</button>
      <button type="button" onClick={onNo} className="px-1.5 h-5 text-[10px] text-gray-400 hover:text-gray-300 rounded hover:bg-surface-hover transition-colors">No</button>
    </div>
  )
}

const ICONS = {
  copy: <><rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5" /><path d="M10.5 5.5V3.5A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9A1.5 1.5 0 0 0 3.5 10.5H5.5" /></>,
  cloud: <><path d="M4.5 11.5A3 3 0 0 1 4 5.6 4 4 0 0 1 11.8 6 2.75 2.75 0 0 1 11.5 11.5" /><path d="M8 7.5v5M6 10.5l2 2 2-2" /></>,
  refetch: <><path d="M13.5 8A5.5 5.5 0 1 1 8 2.5" /><path d="M8 2.5l3-1.5M8 2.5l1.5 3" /></>,
  external: <><path d="M7 3H3.5A1.5 1.5 0 0 0 2 4.5v8A1.5 1.5 0 0 0 3.5 14h8A1.5 1.5 0 0 0 13 12.5V9M9.5 2H14v4.5M14 2L7.5 8.5" /></>,
  unlink: <><path d="M6.5 9.5l-2 2a2.12 2.12 0 0 0 3 3l2-2M9.5 6.5l2-2a2.12 2.12 0 0 0-3-3l-2 2M5.5 10.5l5-5M2 2l12 12" /></>,
  remove: <g strokeWidth="1"><path d="M3 5h10M6 5V3.5h4V5M5 5v7.5h6V5H5zM7 8v2.5M9 8v2.5" /></g>,
}
