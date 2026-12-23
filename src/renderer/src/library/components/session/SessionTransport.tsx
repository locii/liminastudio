import { useLibraryStore } from '../../store/libraryStore'
import type { SessionRecorder } from '../../hooks/useSessionRecorder'
import { useSessionAccess } from '../../hooks/useSessionAccess'
import { getMixEngine } from '../../lib/mixEngineSingleton'
import { LockIcon } from './ProUpsell'

interface Props {
  recorder: SessionRecorder
  canPlay: boolean
  onUpsell: () => void
}

/** Session Mode's bottom bar: crossfade length, play, record and next. */
export function SessionTransport({ recorder, canPlay, onUpsell }: Props): JSX.Element {
  const { isPro } = useSessionAccess()
  const mixFadeMs = useLibraryStore((s) => s.mixFadeMs)
  const setMixFadeMs = useLibraryStore((s) => s.setMixFadeMs)
  const recording = useLibraryStore((s) => s.recording)
  const playing = useLibraryStore((s) => s.mixPlayback.playing)

  return (
    <div data-tour="session-transport" className="flex items-center px-4 border-t h-[52px] shrink-0 border-surface-border bg-surface-panel">

      {/* Left — xfade slider */}
      <div className="flex items-center flex-1 min-w-0 gap-2">
        <span className="text-[9px] font-bold tracking-widest uppercase text-accent/70 shrink-0">Xfade</span>
        <input
          type="range" min={2000} max={40000} step={1000} value={mixFadeMs}
          onChange={(e) => setMixFadeMs(Number(e.target.value))}
          onMouseUp={(e) => (e.target as HTMLInputElement).blur()}
          className="w-24 h-1 rounded-full appearance-none cursor-ew-resize bg-surface-hover accent-[#f2a65a]"
          title="Crossfade length"
        />
        <span className="text-[9px] font-mono tabular-nums text-gray-400 w-7 text-right shrink-0">{Math.round(mixFadeMs / 1000)}s</span>
      </div>

      {/* Centre — transport buttons */}
      <div className="flex items-center gap-1 shrink-0">
        <button type="button" disabled={!canPlay} onClick={() => getMixEngine().toggle()}
          className={`flex items-center justify-center w-9 h-9 mx-1 rounded-full transition-colors ${!canPlay ? 'text-gray-500 cursor-not-allowed bg-surface-hover' : playing ? 'text-white bg-accent hover:bg-accent/80' : 'text-gray-300 bg-surface-hover hover:bg-accent hover:text-white'}`}
          title={playing ? 'Pause' : 'Play'}>
          {playing
            ? <svg className="w-3.5 h-3.5" viewBox="0 0 10 10" fill="currentColor"><rect x="1.5" y="1" width="2.5" height="8" rx="0.5" /><rect x="6" y="1" width="2.5" height="8" rx="0.5" /></svg>
            : <svg className="w-3.5 h-3.5" viewBox="0 0 10 10" fill="currentColor"><path d="M2 1.5l7 3.5-7 3.5V1.5z" /></svg>}
        </button>

        {isPro ? (
          <span data-tour="session-record" className="flex items-center shrink-0">
            {recording ? (
              <button type="button" onClick={recorder.askToSave} title="Stop recording"
                className="flex items-center justify-center w-8 h-8 text-red-400 transition-colors border rounded-full border-red-500/50 hover:text-red-300 hover:bg-red-500/10 shrink-0">
                <svg className="w-3 h-3" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="2" width="8" height="8" rx="1" /></svg>
              </button>
            ) : (
              <button type="button" disabled={!canPlay || recorder.step === 'naming'}
                onClick={recorder.beginNaming}
                title="Record this session (tracklist + edits)"
                className={`flex items-center justify-center transition-colors border rounded-full w-8 h-8 disabled:opacity-30 shrink-0 ${recorder.step === 'naming' ? 'border-red-500/50 text-red-400 bg-red-500/10' : 'text-gray-500 border-surface-border hover:text-red-400 hover:border-red-500/50 hover:bg-red-500/10'}`}>
                <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
              </button>
            )}
          </span>
        ) : (
          <button type="button" onClick={() => onUpsell()} title="Recording is a Pro feature"
            className="relative flex items-center justify-center w-8 h-8 text-gray-500 transition-colors border rounded-full border-surface-border hover:text-accent hover:border-accent/50 hover:bg-accent/10 shrink-0">
            <span className="w-2.5 h-2.5 bg-gray-600 rounded-full" />
            <LockIcon className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-surface-panel rounded-full p-px" />
          </button>
        )}

        <button type="button" disabled={!canPlay} onClick={() => getMixEngine().next()}
          className="flex items-center justify-center w-8 h-8 text-gray-500 transition-colors border rounded-full border-surface-border hover:text-white hover:border-accent/50 hover:bg-accent/10 disabled:opacity-30"
          title="Fade to next track">
          <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="currentColor"><path d="M10 2h-1.5v8H10zM1.5 2l6 4-6 4V2z" /></svg>
        </button>
      </div>

      {/* Right — spacer to mirror left */}
      <div className="flex-1" />
    </div>
  )
}
