import { useLibraryStore } from '../../store/libraryStore'
import { VerticalSlider } from './VerticalSlider'
import { MIX_FEATURES } from '../../lib/mixFeatures'

/** Four sliders that favour or avoid tracks by feel. */
export function FeelEq(): JSX.Element {
  const mixFeatureTargets = useLibraryStore((s) => s.mixFeatureTargets)
  const setMixFeatureTarget = useLibraryStore((s) => s.setMixFeatureTarget)
  const clearMixFeatureTargets = useLibraryStore((s) => s.clearMixFeatureTargets)

  return (
    <div className="p-3 mt-2 border rounded border-surface-border bg-surface-panel">
      <div className="flex justify-around gap-3 h-44">
        {MIX_FEATURES.map(({ key, label, short, color }) => {
          const w = mixFeatureTargets[key] ?? 0
          const active = w !== 0
          return (
            <div key={key} className="flex flex-col items-center flex-1 h-full gap-1" title={label}>
              <span className="text-[9px] tabular-nums h-3" style={{ color: active ? color : '#4b5563' }}>
                {active ? `${w > 0 ? '+' : ''}${Math.round(w * 100)}` : '0'}
              </span>
              <VerticalSlider value={w} color={color} onChange={(v) => setMixFeatureTarget(key, v)} />
              <button type="button" onClick={() => setMixFeatureTarget(key, 0)}
                className="text-[9px] tracking-wide transition-colors hover:opacity-80"
                style={{ color: active ? color : '#6b7280' }}
                title="Reset band to neutral">
                {short}
              </button>
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-between pt-2 mt-1 border-t border-surface-border">
        <p className="text-[9px] text-gray-500 leading-tight max-w-[70%]">Boost (up) or cut (down) each dimension — center is off. Steers the pool &amp; the random pick.</p>
        {Object.keys(mixFeatureTargets).length > 0 && <button type="button" onClick={() => clearMixFeatureTargets()} className="text-[10px] text-gray-500 hover:text-gray-400 transition-colors shrink-0">Reset</button>}
      </div>
    </div>
  )
}
