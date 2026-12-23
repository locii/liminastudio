import { useEffect, useState } from 'react'

/** Small building blocks of the track panel. */

export function SectionHeader({ label, open, onToggle }: { label: string; open: boolean; onToggle: () => void }): JSX.Element {
  return (
    <button type="button" onClick={onToggle} className="flex justify-between items-center w-full text-left group">
      <span className="text-[10px] text-gray-400 uppercase tracking-wider">{label}</span>
      <svg
        className={`w-3 h-3 text-gray-500 group-hover:text-gray-400 transition-all shrink-0 ${open ? '':'-rotate-90'}`}
        viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
      >
        <path d="M2 4l4 4 4-4" />
      </svg>
    </button>
  )
}

export function Row({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="flex gap-2 justify-between items-baseline">
      <span className="text-[10px] text-gray-400 uppercase tracking-wider shrink-0">{label}</span>
      <span className="text-[11px] text-gray-200 text-right truncate">{value}</span>
    </div>
  )
}

export function EditableRow({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }): JSX.Element {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  useEffect(() => { setDraft(value) }, [value])

  function commit(): void {
    setEditing(false)
    if (draft !== value) onSave(draft)
  }

  return (
    <div className="flex gap-2 justify-between items-baseline">
      <span className="text-[10px] text-gray-400 uppercase tracking-wider shrink-0">{label}</span>
      {editing ? (
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit() } if (e.key === 'Escape') { setDraft(value); setEditing(false) } }}
          className="flex-1 min-w-0 text-right text-[11px] text-gray-200 bg-transparent border-b border-accent/50 outline-none"
          autoFocus
        />
      ) : (
        <button
          type="button"
          onClick={() => { setDraft(value); setEditing(true) }}
          className="text-[11px] text-gray-200 text-right truncate hover:text-white min-w-0 max-w-[180px]"
          title="Click to edit"
        >
          {value.trim() || <span className="text-gray-500">—</span>}
        </button>
      )}
    </div>
  )
}

export function TagInput({ onAdd }: { onAdd: (tag: string) => void }): JSX.Element {
  return (
    <input
      type="text"
      placeholder="+ tag"
      className="w-16 text-[10px] bg-transparent text-gray-400 placeholder-gray-700 outline-none"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ',') {
          e.preventDefault()
          const val = (e.target as HTMLInputElement).value.trim()
          if (val) { onAdd(val); (e.target as HTMLInputElement).value = '' }
        }
      }}
    />
  )
}
