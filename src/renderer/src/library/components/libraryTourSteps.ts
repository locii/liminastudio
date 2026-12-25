import type { TourStep } from '../../ui/GuidedTour'

/** Guided tour of the Library. Targets are `data-tour` attributes in Library components. */
export const LIBRARY_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Library',
    body: 'This quick tour covers the key features. Click Next or press → to step through, or Skip to jump straight in.',
    placement: 'center',
  },
  {
    id: 'add-folder',
    title: 'Adding Music Folders',
    body: 'Click Add Folder to pick a folder from disk — Limina scans it and imports all audio files automatically. You can also drag any folder from Finder directly into the left panel.',
    target: '[data-tour="add-folder"]',
    placement: 'bottom',
    spotlight: true,
  },
  {
    id: 'folder-panel',
    title: 'Browse by Folder, Tag, or Playlist',
    body: 'Switch between Folders, Tags, and Playlists at the top of this panel. Click any item to filter the file list. Drag new folders from Finder straight onto this panel to add them.',
    target: '[data-tour="folder-panel"]',
    placement: 'right',
    spotlight: true,
  },
  {
    id: 'search-bar',
    title: 'Search & Filter',
    body: 'Search across filenames, artists, albums, and tags in real time. Use the filter chips to show only Pending Music for Breathwork matches, Duplicate matches, or files you\'ve removed from the library.',
    target: '[data-tour="search-bar"]',
    placement: 'bottom',
    spotlight: true,
  },
  {
    id: 'column-headers',
    title: 'Sorting & Audio Features',
    body: 'Click any column header to sort. Shift+click a second header to add a secondary sort — a number badge shows the sort order. Audio feature columns (Intensity, Affective, Activation, Spaciousness, Tension, Energy, Valence, Danceability) populate automatically once a track is matched to Music for Breathwork.',
    target: '[data-tour="column-headers"]',
    placement: 'bottom',
    spotlight: true,
  },
  {
    id: 'track-panel',
    title: 'Track Details Panel',
    body: 'Click any file to open its details on the right. View and edit the artist, album, breathwork phase, tags, and notes. The waveform lets you preview the audio — click to play, scrub to seek. Drag the file icon from the panel header directly into Limina Studio to add it to a mix.',
    placement: 'center',
  },
  {
    id: 'mfb-matching',
    title: 'Music for Breathwork Matching',
    body: 'Limina automatically matches your files to the Music for Breathwork catalogue and enriches them with artist info, audio features, and breathwork tags. The full library needs Pro; a free account matches the tracks in your own playlists. Matched files show a "pending" badge — click it to apply just that track, or use Apply All in the toolbar to stamp everything at once.',
    placement: 'center',
  },
  {
    id: 'playlists-tab',
    title: 'Music for Breathwork Playlists',
    body: 'Sign in with your Music for Breathwork account to sync your curated playlists. The file list shows which tracks you own and flags any missing ones — click a missing track to search for the file on disk or browse for it manually.',
    target: '[data-tour="playlists-tab"]',
    placement: 'right',
    spotlight: true,
  },
  {
    id: 're-index',
    title: 'Re-index & Rescan',
    body: 'Re-index runs the Music for Breathwork matcher again over any unmatched files — useful after adding new music. Rescan refreshes all watched folders to pick up files added outside the app. Use the backup clock icon to restore a previous catalogue snapshot if anything goes wrong.',
    target: '[data-tour="re-index"]',
    placement: 'bottom',
    spotlight: true,
  },
  {
    id: 'done',
    title: 'You\'re all set!',
    body: 'Add folders, let Limina match them to Music for Breathwork, sort by audio features to find the right energy, then drag tracks into Limina Studio. Come back to this tour any time with the ? button in the toolbar.',
    placement: 'center',
  },
]
