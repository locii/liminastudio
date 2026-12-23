import { useCallback, useState } from 'react'
import { cancelRecording, startRecording, stopRecording } from '../lib/sessionRecorder'

export type RecorderStep = 'idle' | 'naming' | 'recording' | 'confirming'

export interface SessionRecorder {
  step: RecorderStep
  name: string
  setName: (name: string) => void
  /** The recording just saved, until its chip is dismissed. */
  saved: { id: string; name: string } | null
  dismissSaved: () => void
  beginNaming: () => void
  cancelNaming: () => void
  start: () => void
  /** Ask whether to save. Recording carries on until the answer. */
  askToSave: () => void
  keepRecording: () => void
  save: () => void
  discard: () => void
}

/** Steps of recording a session: name it, record, then save or discard. */
export function useSessionRecorder(recording: boolean): SessionRecorder {
  const [naming, setNaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [name, setName] = useState('')
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null)

  const beginNaming = useCallback(() => {
    setName(`${new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric' })} Session`)
    setNaming(true)
    setSaved(null)
  }, [])
  const start = useCallback(() => { startRecording(); setNaming(false) }, [])
  const save = useCallback(() => {
    const session = stopRecording(name.trim())
    setConfirming(false)
    if (session) setSaved({ id: session.id, name: session.name })
  }, [name])
  const discard = useCallback(() => { cancelRecording(); setConfirming(false) }, [])

  return {
    step: naming ? 'naming' : confirming ? 'confirming' : recording ? 'recording' : 'idle',
    name, setName, saved, beginNaming, start, save, discard,
    dismissSaved: useCallback(() => setSaved(null), []),
    cancelNaming: useCallback(() => setNaming(false), []),
    askToSave: useCallback(() => setConfirming(true), []),
    keepRecording: useCallback(() => setConfirming(false), []),
  }
}
