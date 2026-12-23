import { useRef, useState } from 'react'
import { useLibraryStore } from '../store/libraryStore'
import { syncLibraryToMfb } from '../lib/syncLibrary'

/** First-run setup: add a folder, then watch it being scanned and matched. */
export function WelcomeScreen({ onAddFolder, hasContent, onClose, indexing }: {
  onAddFolder: (path?: string) => void
  hasContent: boolean
  onClose?: () => void
  indexing: boolean
}): JSX.Element {
  const [isDragOver, setIsDragOver] = useState(false)
  const dragCounterRef = useRef(0)
  const scanning = useLibraryStore((s) => s.scanning)
  const fileCount = useLibraryStore((s) => s.files.length)
  const folderAdded = useLibraryStore((s) => s.watchedFolders.length > 0)
  const pendingCount = useLibraryStore((s) => Object.keys(s.pendingMatches).length)
  const applyAll = useLibraryStore((s) => s.applyAllPendingMatches)

  const onDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    dragCounterRef.current++
    setIsDragOver(true)
  }

  const onDragOver = (e: React.DragEvent) => { e.preventDefault() }

  const onDragLeave = () => {
    dragCounterRef.current--
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0
      setIsDragOver(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    dragCounterRef.current = 0
    setIsDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) {
      // Electron 32+ dropped File.path; resolve via webUtils in the preload.
      const path = window.electronAPI.getPathForFile(file)
      if (path) onAddFolder(path)
    }
  }

  // Show progress once scanning starts or a folder has been added
  if (folderAdded || scanning) {
    const scanDone = !scanning && fileCount > 0
    // Scan has finished (folder registered, no longer scanning) — always offer a
    // way forward from here, even if the folder held no audio.
    const scanFinished = folderAdded && !scanning
    const isWorking = scanning || indexing

    return (
      <div className="flex items-center flex-1 overflow-y-auto">
        <div className="flex flex-col items-center w-full max-w-lg gap-8 px-8 py-16 mx-auto">
          <div className="text-center">
            <h2 className="text-lg font-semibold text-gray-100">Setting up your library</h2>
          </div>

          <div className="flex flex-col w-full gap-4">
            <ProgressLine
              active={scanning}
              done={scanDone}
              text={scanning ? 'Scanning folder…' : `Found ${fileCount.toLocaleString()} file${fileCount === 1 ? '' : 's'}`}
            />
            <ProgressLine
              active={scanDone && indexing}
              done={scanDone && !indexing}
              text={
                !scanDone ? 'Matching with Music for Breathwork database'
                : indexing ? 'Matching with Music for Breathwork database…'
                : 'Matched with Music for Breathwork database'
              }
            />
          </div>

          {scanFinished && (
            <p className="text-[12px] text-center max-w-sm leading-relaxed">
              {pendingCount > 0 ? (
                <span className="text-gray-400">
                  <span className="font-semibold text-accent">{pendingCount.toLocaleString()} track{pendingCount === 1 ? '' : 's'}</span> matched with Music for Breathwork — apply to sync phase tags &amp; audio features to your library.
                </span>
              ) : fileCount === 0 ? (
                <span className="text-gray-500">No audio files found in that folder — try another.</span>
              ) : (
                <span className="text-gray-500">
                  {isWorking ? 'Matching with Music for Breathwork…' : 'Your library is ready.'}
                </span>
              )}
            </p>
          )}

          {scanFinished && (
            <div className="flex flex-col items-center gap-3">
              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => { applyAll(); syncLibraryToMfb(); onClose?.() }}
                  className="flex items-center gap-2 px-5 py-2 text-[13px] font-medium text-white bg-accent hover:bg-accent/80 rounded-lg transition-colors"
                >
                  Apply {pendingCount.toLocaleString()} match{pendingCount === 1 ? '' : 'es'} &amp; open Library
                  <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 6h8M6 2l4 4-4 4" />
                  </svg>
                </button>
              )}
              {onClose && (pendingCount > 0 ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="text-[12px] text-gray-500 hover:text-gray-300 transition-colors"
                >
                  Skip for now
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex items-center gap-2 px-5 py-2 text-[13px] font-medium text-white bg-accent hover:bg-accent/80 rounded-lg transition-colors"
                >
                  Continue to Library
                  <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 6h8M6 2l4 4-4 4" />
                  </svg>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // Initial state — drop zone
  return (
    <div className="flex items-center flex-1 overflow-y-auto">
      <div className="flex flex-col items-center w-full max-w-lg gap-8 px-8 py-12 mx-auto">

        {onClose && hasContent && (
          <div className="self-end">
            <button type="button" onClick={onClose} className="text-[11px] text-gray-500 hover:text-gray-300 transition-colors">
              ← Back to library
            </button>
          </div>
        )}

        {!hasContent && (
          <>
            <div className="text-center">
              <h2 className="text-lg font-semibold text-gray-100">Build your intelligent music library.</h2>
              <p className="text-[13px] text-gray-500 mt-1.5 leading-relaxed">
                Limina scans your folders, organises your tracks, and connects with Music for Breathwork to unlock powerful tagging and categorisation.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onAddFolder()}
              onDragEnter={onDragEnter}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={handleDrop}
              className={`w-full flex flex-col items-center gap-4 py-14 px-8 rounded-xl border-2 border-dashed transition-all cursor-pointer ${
                isDragOver
                  ? 'border-accent bg-accent/5 text-accent'
                  : 'border-surface-border bg-surface-panel hover:border-accent/40 hover:bg-surface-hover text-gray-500 hover:text-gray-400'
              }`}
            >
              <svg className="w-10 h-10 pointer-events-none" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 15a3 3 0 013-3h6l3 3h16a3 3 0 013 3v11a3 3 0 01-3 3H9a3 3 0 01-3-3V15z" />
                <path d="M20 21v7M17 24l3-3 3 3" />
              </svg>
              <div className="text-center pointer-events-none">
                <p className="text-[14px] font-medium text-gray-200">
                  {isDragOver ? 'Drop to add folder' : 'Drop a folder here'}
                </p>
                <p className="text-[12px] text-gray-500 mt-1">or click to browse</p>
              </div>
            </button>

            <p className="text-[11px] text-gray-600 tracking-wide">
              WAV · MP3 · AIFF · FLAC · M4A · OGG
            </p>
          </>
        )}
      </div>
    </div>
  )
}

function ProgressLine({ done, active, text }: { done: boolean; active: boolean; text: string }): JSX.Element {
  return (
    <div className="flex items-center gap-3">
      {done ? (
        <svg className="w-4 h-4 text-green-400 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 8.5l3 3 7-7" />
        </svg>
      ) : active ? (
        <svg className="w-4 h-4 text-accent shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M8 2a6 6 0 016 6" />
        </svg>
      ) : (
        <span className="w-4 h-4 shrink-0" />
      )}
      <span className={`text-[13px] ${done ? 'text-gray-500' : active ? 'text-gray-200' : 'text-gray-500'}`}>
        {text}
      </span>
    </div>
  )
}
