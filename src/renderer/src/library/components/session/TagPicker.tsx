import { useMemo, useState } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import { startTagNow } from '../../lib/sessionQueue'

/** Searchable list of tags, most used first. Click filters the pool, double-click plays the tag now. */
export function TagPicker({ onClose }: { onClose: () => void }): JSX.Element {
  const files = useLibraryStore((s) => s.files)
  const mixTags = useLibraryStore((s) => s.mixTags)
  const addMixTag = useLibraryStore((s) => s.addMixTag)
  const [tagQuery, setTagQuery] = useState('')
  const allTags = useMemo(() => {
    const counts = new Map<string, number>()
    for (const f of files) for (const t of f.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [files])

  return (
    <div className="mt-2 border rounded border-surface-border bg-surface-panel">
      <input type="text" autoFocus value={tagQuery} onChange={(e) => setTagQuery(e.target.value)} placeholder="Filter tags…"
        className="w-full bg-transparent px-2.5 py-1.5 text-[11px] text-gray-300 placeholder-gray-700 outline-none border-b border-surface-border" />
      <div className="py-1 overflow-y-auto max-h-40">
        {allTags.filter(([t]) => !mixTags.includes(t) && t.toLowerCase().includes(tagQuery.toLowerCase())).slice(0, 60).map(([tag, count]) => (
          <button key={tag} type="button"
            onClick={() => { addMixTag(tag); setTagQuery('') }}
            onDoubleClick={() => { startTagNow(tag); setTagQuery(''); onClose() }}
            title="Add more tags to filter available tracks · double-click to play this tag now"
            className="w-full flex items-center justify-between px-2.5 py-1 text-left text-[11px] text-gray-400 hover:bg-surface-hover hover:text-gray-200 transition-colors">
            <span className="truncate">{tag}</span><span className="text-[10px] text-gray-500 tabular-nums ml-2">{count}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
