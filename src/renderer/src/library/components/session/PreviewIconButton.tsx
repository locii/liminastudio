// Small waveform/preview icon button, revealed on row hover.
export function PreviewIconButton({ onClick }: { onClick: (e: React.MouseEvent) => void }): JSX.Element {
  return (
    <button type="button" onClick={onClick} title="Preview / set fade-in point"
      className="flex items-center justify-center w-4 h-4 text-gray-500 transition-all opacity-0 shrink-0 group-hover:opacity-100 hover:text-accent">
      <svg className="w-3 h-3" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
        <path d="M1 7h1.5M11.5 7H13M4 4v6M6 2.5v9M8 4.5v5M10 3.5v7" />
      </svg>
    </button>
  )
}
