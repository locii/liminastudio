import { useEffect } from 'react'
import { addFileToTrack } from '../lib/addClip'
import { addTracksFromFiles } from '../lib/mixActions'
import { useSessionStore } from '../store/sessionStore'
import { useTransportStore } from '../store/transportStore'
import { isEditableFocused } from '../../isEditableFocused'
import { isDialogOpen } from '../../useDialog'

interface Actions {
  onSave: () => Promise<void>
  onSaveAs: () => Promise<void>
  onOpen: () => void
  onExport: () => void
  onShowPlayhead: () => void
}

/** Editing shortcuts of the mix. Playback and zoom keys are in TransportBar. Pass stable callbacks. */
export function useMixShortcuts({ onSave, onSaveAs, onOpen, onExport, onShowPlayhead }: Actions): void {
  useEffect(() => {
    const handler = async (e: KeyboardEvent): Promise<void> => {
      if (isDialogOpen()) return
      const { selectedClipId, selectedClipIds, undo, redo, copyClip, removeClips, pasteClip, selectClip, splitClip } = useSessionStore.getState()
      const mod = e.metaKey || e.ctrlKey
      const inInput = isEditableFocused()

      // In a text field, undo/cut/copy/paste must edit the text — leave the
      // event alone so the native Edit menu roles handle it.
      if (inInput && mod && ['z', 'c', 'x', 'v'].includes(e.key.toLowerCase())) return

      if (mod && !e.shiftKey && e.key === 's') { e.preventDefault(); await onSave(); return }
      if (mod && e.shiftKey && e.key === 's') { e.preventDefault(); await onSaveAs(); return }
      if (mod && e.key === 'e') { e.preventDefault(); onExport(); return }
      if (mod && !e.shiftKey && e.key === 'z') { e.preventDefault(); undo(); return }
      if (mod && e.shiftKey && e.key === 'z') { e.preventDefault(); redo(); return }
      if (mod && e.key === 'o') { e.preventDefault(); onOpen(); return }
      if (mod && e.key === 't') { e.preventDefault(); await addTracksFromFiles(); return }
      if (mod && e.key === 'c' && (selectedClipId ?? selectedClipIds[0])) { e.preventDefault(); copyClip(selectedClipId ?? selectedClipIds[0]); return }
      if (mod && e.key === 'x' && selectedClipIds.length > 0) { e.preventDefault(); copyClip(selectedClipId ?? selectedClipIds[0]); removeClips(selectedClipIds); return }
      if (mod && e.key === 'v') {
        e.preventDefault()
        if (useSessionStore.getState().copiedClip) {
          pasteClip(useTransportStore.getState().playhead, useSessionStore.getState().selectedTrackId ?? undefined)
        } else {
          const filePath = await window.electronAPI.readClipboardPath()
          if (filePath) {
            const tracks = useSessionStore.getState().tracks
            const targetTrackId = useSessionStore.getState().selectedTrackId ?? tracks[0]?.id
            if (targetTrackId) {
              await addFileToTrack({ filePath, trackId: targetTrackId, startTime: useTransportStore.getState().playhead })
            }
          }
        }
        return
      }

      if (mod && e.key === 'a' && !inInput) {
        e.preventDefault()
        const allIds = useSessionStore.getState().clips.map((c) => c.id)
        useSessionStore.setState({ selectedClipIds: allIds })
        return
      }

      if (inInput) return

      if (e.key === 'p' || e.key === 'P') { e.preventDefault(); onShowPlayhead(); return }
      if (e.key === 'Escape') { selectClip(null); return }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClipIds.length > 0) {
        e.preventDefault()
        removeClips(selectedClipIds)
      }
      if (e.key === 's' && selectedClipId) {
        e.preventDefault()
        splitClip(selectedClipId, useTransportStore.getState().playhead)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onSave, onSaveAs, onOpen, onExport, onShowPlayhead])
}
