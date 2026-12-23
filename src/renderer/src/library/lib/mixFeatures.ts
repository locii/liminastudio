// Curated MFB audio features exposed as the 4-band "feel" EQ (all 0–1 scaled).
// Colours match the Music for Breathwork phase-analysis chart.
export const MIX_FEATURES: { key: string; label: string; short: string; color: string }[] = [
  { key: 'affective_intensity', label: 'Affective Intensity', short: 'AFF', color: '#E2615C' },
  { key: 'activation_intensity', label: 'Activating Intensity', short: 'ACT', color: '#F2A65A' },
  { key: 'tension', label: 'Tension', short: 'TEN', color: '#C46BE3' },
  { key: 'spaciousness', label: 'Spaciousness', short: 'SPA', color: '#4FB0C6' },
]
