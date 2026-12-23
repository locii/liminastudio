import { Dialog } from '../../../ui/Dialog'

const PRICING_URL = 'https://musicforbreathwork.com/pricing'

/** Shown when a free user taps a Pro feature in Session Mode. */
export function ProUpsell({ onClose }: { onClose: () => void }): JSX.Element {
  return (
    <Dialog
      onClose={onClose}
      label="Unlock Session Mode Pro"
      className="gap-4 p-5 w-full max-w-sm rounded-xl"
      backdropClassName="z-[60] items-center p-6 bg-black/70"
    >
      <div className="flex items-center gap-2">
        <LockIcon className="w-4 h-4" />
        <h2 className="text-sm font-semibold text-white">Unlock Session Mode Pro</h2>
      </div>
      <p className="text-[11px] text-gray-500 leading-relaxed">
        Playing and building a live mix is free. <span className="text-gray-300">Pro</span> adds the tools
        to keep what you play:
      </p>
      <ul className="flex flex-col gap-1.5 text-[11px] text-gray-400">
        {['Record the blow-by-blow of a live session', 'Save reusable templates', 'Load & replay past sessions'].map((t) => (
          <li key={t} className="flex items-center gap-2">
            <svg className="w-3 h-3 text-accent shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.5l2.5 2.5 4.5-5.5" /></svg>
            {t}
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onClose}
          className="px-3 py-1.5 text-[11px] text-gray-400 rounded border border-surface-border hover:text-gray-200 hover:bg-surface-hover transition-colors">
          Not now
        </button>
        <button type="button" onClick={() => window.open(PRICING_URL, '_blank')}
          className="px-3 py-1.5 text-[11px] font-medium text-white rounded bg-accent hover:bg-accent/80 transition-colors">
          Learn about Pro
        </button>
      </div>
    </Dialog>
  )
}

/** Padlock on locked features. */
export function LockIcon({ className = 'w-3 h-3 shrink-0' }: { className?: string }): JSX.Element {
  return (
    <svg className={`text-accent ${className}`} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="5.5" width="7" height="5" rx="1" /><path d="M4 5.5V4a2 2 0 014 0v1.5" />
    </svg>
  )
}
