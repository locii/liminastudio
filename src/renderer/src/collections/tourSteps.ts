import type { TourStep } from '../ui/GuidedTour'

/** Guided tours of Playlists and Sessions. */
export const PLAYLISTS_STEPS: TourStep[] = [
  {
    id: 'playlists-welcome',
    title: 'Welcome to Playlists',
    body: 'Your Music for Breathwork playlists live here. Select one to see which tracks you already own, preview them, and open the playlist in Session Mode.',
    placement: 'center',
  },
  {
    id: 'playlists-filter',
    title: 'Filter & Search',
    body: 'Type here to filter your playlists by name.',
    target: '[data-tour="collections-filter"]',
    placement: 'bottom',
    spotlight: true,
  },
  {
    id: 'collections-playlists',
    title: 'Music for Breathwork Playlists',
    body: 'Your curated MFB playlists appear here once you\'re signed in. Click a playlist to see which tracks you own and preview them.',
    target: '[data-tour="collections-playlists"]',
    placement: 'right',
    spotlight: true,
  },
  {
    id: 'playlists-detail',
    title: 'Detail Panel',
    body: 'The selected playlist\'s tracks appear here, grouped by section, with what you own and what\'s missing.',
    target: '[data-tour="collections-detail"]',
    placement: 'left',
    spotlight: true,
  },
]

export const SESSIONS_STEPS: TourStep[] = [
  {
    id: 'sessions-welcome',
    title: 'Welcome to Sessions',
    body: 'Sessions gathers your session templates, recorded live sessions and saved mixes. Select any item on the left to see its details.',
    placement: 'center',
  },
  {
    id: 'sessions-filter',
    title: 'Filter & Search',
    body: 'Type here to filter across templates, recorded sessions and mix files.',
    target: '[data-tour="collections-filter"]',
    placement: 'bottom',
    spotlight: true,
  },
  {
    id: 'collections-templates',
    title: 'Session Templates',
    body: 'Save your Session Mode queue as a reusable template. Load it here to quickly restore a set of tags, generators, and tracks.',
    target: '[data-tour="collections-templates"]',
    placement: 'right',
    spotlight: true,
  },
  {
    id: 'collections-sessions',
    title: 'Recorded Sessions',
    body: 'When you record a live session in Session Mode, it appears here with a full tracklist. Open it in Session Mode to replay it, or in Mix Mode to edit the timeline.',
    target: '[data-tour="collections-sessions"]',
    placement: 'right',
    spotlight: true,
  },
  {
    id: 'collections-mixes',
    title: 'Recent Mixes',
    body: 'Mix files (.limina) you\'ve saved appear here. Click to preview the tracklist, then open in Mix Mode to continue editing.',
    target: '[data-tour="collections-mixes"]',
    placement: 'right',
    spotlight: true,
  },
  {
    id: 'sessions-detail',
    title: 'Detail Panel',
    body: 'Select any item on the left to see its details — tracks, timestamps, durations, and actions like Open in Mix or Load in Session.',
    target: '[data-tour="collections-detail"]',
    placement: 'left',
    spotlight: true,
  },
]
