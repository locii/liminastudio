import { useEffect } from 'react'

/** Says who signed in, for a few seconds. */
export function LoginFlash({ name, onDismiss }: { name: string; onDismiss: () => void }): JSX.Element {
  useEffect(() => {
    const t = setTimeout(onDismiss, 4000)
    return () => clearTimeout(t)
  }, [onDismiss])

  return (
    <div className="flex items-center justify-between px-4 py-2 bg-accent/15 border-b border-accent/30 text-[11px] text-accent shrink-0">
      <span>Signed in as {name}</span>
      <button type="button" onClick={onDismiss} className="ml-4 transition-opacity opacity-60 hover:opacity-100" aria-label="Dismiss">
        <svg className="w-3 h-3" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <path d="M2 2l6 6M8 2l-6 6" />
        </svg>
      </button>
    </div>
  )
}
