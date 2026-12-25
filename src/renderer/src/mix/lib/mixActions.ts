/** Menu actions that work on the whole mix. */
import { useSessionStore } from '../store/sessionStore'
import { useToastStore } from '../store/toastStore'
import { matchLoudnessAll } from '../utils/autoGain'
import { clipName, finishAddingClip } from './addClip'
import { metadataFromTrack } from './clipMetadata'
import { rebuildWaveform } from './waveforms'
import { PRO_LIBRARY_MESSAGE, isProRequired } from '../../proRequired'

const toast = useToastStore.getState().add

/** Pick audio files and add each on its own track. */
export async function addTracksFromFiles(): Promise<void> {
  const files = await window.electronAPI.openAudioFiles()
  for (const file of files) {
    const { clip } = useSessionStore.getState().addTrackWithClip({
      name: clipName(file.name),
      filePath: file.path,
      duration: file.duration,
    })
    finishAddingClip(clip)
  }
}

/** Set every clip to the same loudness. */
export async function matchLoudness(): Promise<void> {
  if (useSessionStore.getState().clips.length === 0) return
  toast('Measuring loudness…', 'info')
  const { changed, failed } = await matchLoudnessAll()
  toast(
    `Matched loudness on ${changed} clip${changed !== 1 ? 's' : ''}${failed ? ` · ${failed} couldn't be measured` : ''} (undo with ⌘Z)`,
    failed ? 'error' : 'success',
  )
}

/** Read every waveform again from its file. */
export async function rebuildAllWaveforms(): Promise<void> {
  const { clips } = useSessionStore.getState()
  const uniquePaths = [...new Set(clips.map((c) => c.filePath))]
  if (uniquePaths.length === 0) { toast('No clips to rebuild', 'info'); return }

  toast(`Rebuilding ${uniquePaths.length} waveform${uniquePaths.length !== 1 ? 's' : ''}…`, 'info')

  const results = await Promise.all(
    uniquePaths.map((path) => rebuildWaveform(path, clips.find((c) => c.filePath === path)?.duration ?? 0)),
  )
  const ok = results.filter((r) => r === 'ok').length
  const empty = results.filter((r) => r === 'empty').length
  const failed = results.filter((r) => r === 'failed').length
  if (ok === uniquePaths.length) {
    toast(`Rebuilt ${ok} waveform${ok !== 1 ? 's' : ''}`, 'success')
  } else {
    const parts = [`${ok} rebuilt`]
    if (empty > 0) parts.push(`${empty} empty (no audio data)`)
    if (failed > 0) parts.push(`${failed} failed`)
    toast(parts.join(', '), empty + failed > 0 ? 'error' : 'success', 7000)
  }
}

/** Refresh the online details of every linked clip. */
export async function syncAllMfb(): Promise<void> {
  const { clips } = useSessionStore.getState()
  const matched = clips.filter((c) => c.mfbTrackId != null)
  if (matched.length === 0) { toast('No MFB-linked clips to sync', 'info'); return }
  toast(`Syncing MFB data for ${matched.length} clip${matched.length !== 1 ? 's' : ''}…`, 'info')
  let done = 0
  let needPro = 0
  for (const clip of matched) {
    try {
      useSessionStore.getState().updateClip(clip.id, metadataFromTrack(await window.electronAPI.mfbGetTrack(clip.mfbTrackId!)))
      done++
    } catch (err) {
      // Skip per-clip failures.
      if (isProRequired(err)) needPro++
    }
  }
  const synced = `Synced MFB data for ${done} clip${done !== 1 ? 's' : ''}`
  if (needPro > 0) toast(`${synced}. ${needPro} not synced: ${PRO_LIBRARY_MESSAGE}`, 'info', 7000)
  else toast(synced, 'success')
}

/** Save the waveforms of the mix as a JSON file. */
export async function exportWaveformData(): Promise<void> {
  const { clips, waveforms, sessionLabel } = useSessionStore.getState()
  const byPath = new Map<string, { filePath: string; fileName: string; duration: number; clipIds: string[] }>()
  for (const c of clips) {
    const existing = byPath.get(c.filePath)
    if (existing) existing.clipIds.push(c.id)
    else byPath.set(c.filePath, { filePath: c.filePath, fileName: c.fileName, duration: c.duration, clipIds: [c.id] })
  }
  const entries = [...byPath.values()].map((info) => {
    const wf = waveforms[info.filePath]
    const peaks = wf?.peaks ?? []
    return {
      filePath: info.filePath,
      fileName: info.fileName,
      duration: info.duration,
      clipIds: info.clipIds,
      format: 'interleaved-min-max',
      numPairs: peaks.length >> 1,
      loaded: !wf?.loading && peaks.length > 0,
      peaks,
    }
  })
  const payload = {
    exportedAt: new Date().toISOString(),
    sessionLabel,
    app: 'Limina Studio',
    sampleRate: 48000,
    entries,
  }
  const defaultName = `${(sessionLabel || 'session').replace(/[^\w.-]+/g, '_')}-waveforms.json`
  try {
    const saved = await window.electronAPI.exportWaveformData(JSON.stringify(payload, null, 2), defaultName)
    if (saved) toast(`Exported waveform data to ${saved.split('/').pop()}`, 'success')
  } catch (e) {
    toast(`Export failed: ${e}`, 'error')
  }
}
