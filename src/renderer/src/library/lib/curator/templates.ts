import type { CuratorArc } from './types'

/**
 * Built-in journey arcs. The targets are starting points to tune by ear against
 * real sets — Mix's energy arc lane shows what existing good sets look like.
 * Phases use shares of the total, so each template stretches to any length.
 */
export const CURATOR_TEMPLATES: CuratorArc[] = [
  {
    id: 'holotropic-3h',
    name: 'Holotropic 3h',
    defaultMinutes: 180,
    phases: [
      {
        id: 'opening', name: 'Opening', share: 0.12,
        start: { activation_intensity: 0.35 }, end: { activation_intensity: 0.55 },
        preferPhase: ['call-to-adventure', 'jumpstart'],
      },
      {
        id: 'build', name: 'Build', share: 0.23,
        start: { activation_intensity: 0.55, affective_intensity: 0.5, tension: 0.4 },
        end: { activation_intensity: 0.8, affective_intensity: 0.6, tension: 0.6 },
        preferPhase: ['first-hour', 'second-hour-transition'],
      },
      {
        id: 'peak', name: 'Peak', share: 0.2,
        start: { activation_intensity: 0.8, affective_intensity: 0.7, tension: 0.7 },
        end: { activation_intensity: 0.85, affective_intensity: 0.7, tension: 0.8 },
        preferPhase: ['breakthrough-tension', 'breakthrough'],
      },
      {
        id: 'heart', name: 'Heart', share: 0.25,
        start: { activation_intensity: 0.5, affective_intensity: 0.8, tension: 0.4 },
        end: { activation_intensity: 0.35, affective_intensity: 0.7, tension: 0.2 },
        preferPhase: ['second-hour', 'breakthrough-release'],
      },
      {
        id: 'landing', name: 'Landing', share: 0.2,
        start: { activation_intensity: 0.25, affective_intensity: 0.5, spaciousness: 0.6 },
        end: { activation_intensity: 0.1, affective_intensity: 0.3, spaciousness: 0.8 },
        preferPhase: ['third-hour-transition', 'third-hour'],
      },
    ],
  },
  {
    id: 'journey-2h',
    name: 'Two-hour journey',
    defaultMinutes: 120,
    phases: [
      {
        id: 'opening', name: 'Opening', share: 0.12,
        start: { activation_intensity: 0.4 }, end: { activation_intensity: 0.6 },
        preferPhase: ['call-to-adventure', 'jumpstart'],
      },
      {
        id: 'build', name: 'Build', share: 0.25,
        start: { activation_intensity: 0.6, affective_intensity: 0.5, tension: 0.45 },
        end: { activation_intensity: 0.8, affective_intensity: 0.65, tension: 0.65 },
        preferPhase: ['first-hour'],
      },
      {
        id: 'peak', name: 'Peak', share: 0.2,
        start: { activation_intensity: 0.8, affective_intensity: 0.7, tension: 0.75 },
        end: { activation_intensity: 0.8, affective_intensity: 0.75, tension: 0.75 },
        preferPhase: ['breakthrough-tension', 'breakthrough'],
      },
      {
        id: 'heart', name: 'Heart', share: 0.23,
        start: { activation_intensity: 0.45, affective_intensity: 0.8, tension: 0.35 },
        end: { activation_intensity: 0.3, affective_intensity: 0.65, tension: 0.2 },
        preferPhase: ['second-hour', 'breakthrough-release'],
      },
      {
        id: 'landing', name: 'Landing', share: 0.2,
        start: { activation_intensity: 0.2, affective_intensity: 0.45, spaciousness: 0.65 },
        end: { activation_intensity: 0.1, affective_intensity: 0.3, spaciousness: 0.8 },
        preferPhase: ['third-hour-transition', 'third-hour'],
      },
    ],
  },
  {
    id: 'session-90m',
    name: '90-minute session',
    defaultMinutes: 90,
    phases: [
      {
        id: 'opening', name: 'Opening', share: 0.15,
        start: { activation_intensity: 0.4 }, end: { activation_intensity: 0.65 },
        preferPhase: ['call-to-adventure', 'jumpstart', 'first-hour'],
      },
      {
        id: 'peak', name: 'Peak', share: 0.35,
        start: { activation_intensity: 0.7, affective_intensity: 0.6, tension: 0.6 },
        end: { activation_intensity: 0.8, affective_intensity: 0.75, tension: 0.75 },
        preferPhase: ['breakthrough-tension', 'breakthrough'],
      },
      {
        id: 'release', name: 'Release', share: 0.25,
        start: { activation_intensity: 0.45, affective_intensity: 0.8, tension: 0.35 },
        end: { activation_intensity: 0.3, affective_intensity: 0.6, tension: 0.2 },
        preferPhase: ['breakthrough-release', 'second-hour'],
      },
      {
        id: 'landing', name: 'Landing', share: 0.25,
        start: { activation_intensity: 0.2, affective_intensity: 0.4, spaciousness: 0.65 },
        end: { activation_intensity: 0.1, affective_intensity: 0.3, spaciousness: 0.8 },
        preferPhase: ['third-hour-transition', 'third-hour'],
      },
    ],
  },
]

export function curatorTemplate(id: string): CuratorArc | undefined {
  return CURATOR_TEMPLATES.find((t) => t.id === id)
}
