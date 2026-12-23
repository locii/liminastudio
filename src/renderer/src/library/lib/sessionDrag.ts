/** Drag-and-drop types used in Session Mode. */
export const MIX_TAG_DND_TYPE = 'application/x-limina-tag'
export const MIX_TRACK_DND_TYPE = 'application/x-limina-mix-track'
export const MIX_QUEUE_DND_TYPE = 'application/x-limina-mix-queue'
// Marks a drag that originated from a tag-generator's upcoming list, carrying the
// generator's item id so a play (drop on Now Playing) can consume it from there.
export const MIX_UPCOMING_ITEM_DND = 'application/x-limina-mix-upcoming-item'
