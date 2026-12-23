import type { LibraryFile } from '../../types'

/** Mood and energy scores of a track. */
export function AudioFeatures({ file }: { file: LibraryFile }): JSX.Element | null {
  const af = file.audioFeatures
  if (!af) return null
  return (
    <div className="flex flex-col gap-1.5 mt-1">
      {file.audioFeaturesEstimated && (
        <p className="text-[10px] text-gray-500 leading-snug -mt-0.5 mb-0.5" title="This track isn't in the Music for Breathwork catalogue. Features were estimated locally from a 30s clip via Reccobeats and may be approximate.">
          <span className="text-accent">≈ Estimated</span> · not in the MFB catalogue
        </p>
      )}
      <AudioFeatureBar label="Intensity" value={af.intensity} />
      <AudioFeatureBar label="Activation" value={af.activation_intensity} />
      <AudioFeatureBar label="Affective" value={af.affective_intensity} />
      <AudioFeatureBar label="Spaciousness" value={Number(af.spaciousness)} />
      <AudioFeatureBar label="Tension" value={Number(af.tension)} />
      <AudioFeatureLabelRow label="Energy" text={af.energy_label} value={af.energy} />
      <AudioFeatureLabelRow label="Valence" text={af.valence_label} value={af.valence} />
      <AudioFeatureLabelRow label="Danceability" text={af.danceability_label} value={af.danceability} />
      <div className="flex justify-between items-center">
        <span className="text-[10px] text-gray-500 w-20 shrink-0">Tempo</span>
        <span className="text-[10px] text-gray-200">{af.tempo_label || '—'}</span>
        <span className="text-[10px] text-gray-400 tabular-nums">{Number.isFinite(af.tempo) ? `${af.tempo.toFixed(0)} BPM` : '—'}</span>
      </div>
    </div>
  )
}

function AudioFeatureBar({ label, value }: { label: string; value: number | null | undefined }): JSX.Element {
  const v = typeof value === 'number' && Number.isFinite(value) ? value : null
  return (
    <div className="flex gap-2 items-center">
      <span className="text-[10px] text-gray-400 w-20 shrink-0">{label}</span>
      <div className="overflow-hidden flex-1 h-1 rounded-full bg-surface-hover">
        <div className="h-full rounded-full bg-accent/50" style={{ width: `${Math.round((v ?? 0) * 100)}%` }} />
      </div>
      <span className="text-[10px] text-gray-300 tabular-nums w-8 text-right">{v === null ? '—' : v.toFixed(2)}</span>
    </div>
  )
}

function AudioFeatureLabelRow({ label, text, value }: { label: string; text: string; value: number | null | undefined }): JSX.Element {
  const v = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return (
    <div className="flex gap-2 items-center">
      <span className="text-[10px] text-gray-400 w-20 shrink-0">{label}</span>
      <div className="overflow-hidden flex-1 h-1 rounded-full bg-surface-hover">
        <div className="h-full rounded-full bg-accent/50" style={{ width: `${Math.round(v * 100)}%` }} />
      </div>
      <span className="text-[10px] text-gray-200 text-right truncate max-w-[90px]">{text || '—'}</span>
    </div>
  )
}
