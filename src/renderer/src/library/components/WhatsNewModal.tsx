import { useEffect, useState } from 'react'
import { CHANGELOG } from '../data/changelog'
import { Dialog } from '../../ui/Dialog'
import { CloseButton } from '../../ui/CloseButton'

interface Props {
  open: boolean
  onClose: () => void
}

export function WhatsNewModal({ open, onClose }: Props): JSX.Element | null {
  const [visible, setVisible] = useState(false)
  const [pastOpen, setPastOpen] = useState(false)

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => setVisible(true), 10)
      return () => clearTimeout(t)
    }
    setVisible(false)
    return undefined
  }, [open])

  if (!open) return null

  const [current, ...past] = CHANGELOG
  if (!current) return null

  return (
    <Dialog
      onClose={onClose}
      labelledBy="whats-new-title"
      backdropClassName="z-[100] items-center bg-black/60"
      className={`w-[480px] max-h-[78vh] rounded-xl overflow-hidden transition-all duration-200 ${visible ? 'opacity-100' : 'opacity-0 translate-y-2 scale-[0.97]'}`}
    >
      {/* Header */}
      <div className="shrink-0 px-6 pt-6 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold tracking-widest uppercase text-accent/80">
                What&apos;s new
              </span>
              <span className="text-[10px] font-mono text-gray-500">v{current.version}</span>
            </div>
            <h2 id="whats-new-title" className="text-sm font-semibold text-gray-100">Limina Studio updated</h2>
            {current.date && <p className="text-[10px] text-gray-500 mt-0.5">{current.date}</p>}
          </div>
          <CloseButton onClick={onClose} size="w-3 h-3" className="mt-0.5" />
        </div>
      </div>

      <div className="shrink-0 h-px mx-6 bg-surface-border" />

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-4">
        {current.sections.map((section) => (
          <div key={section.title}>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-sm leading-none">{section.icon}</span>
              <span className="text-[11px] font-semibold text-gray-200">{section.title}</span>
            </div>
            <ul className="flex flex-col gap-1 pl-5">
              {section.items.map((item) => (
                <li key={item} className="flex items-start gap-2 text-[11px] text-gray-500 leading-relaxed">
                  <span className="mt-1.5 w-1 h-1 rounded-full bg-accent/50 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}

        {/* Previous versions */}
        {past.length > 0 && (
          <div className="mt-1">
            <button
              onClick={() => setPastOpen((v) => !v)}
              className="flex items-center gap-1.5 text-[10px] text-gray-500 hover:text-gray-400 transition-colors"
            >
              <svg
                className={`w-2.5 h-2.5 transition-transform ${pastOpen ? 'rotate-90' : ''}`}
                viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5"
              >
                <polyline points="4,2 8,6 4,10" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Previous versions
            </button>

            {pastOpen && (
              <div className="mt-3 flex flex-col gap-4 pl-2 border-l border-surface-border">
                {past.map((entry) => (
                  <div key={entry.version}>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-[10px] font-mono text-gray-500">v{entry.version}</span>
                      <span className="text-[10px] text-gray-600">{entry.date}</span>
                    </div>
                    {entry.sections.map((section) => (
                      <div key={section.title} className="mb-2 last:mb-0">
                        <p className="text-[10px] font-medium text-gray-500 mb-1">{section.title}</p>
                        <ul className="flex flex-col gap-0.5 pl-3">
                          {section.items.map((item) => (
                            <li key={item} className="text-[10px] text-gray-500 leading-relaxed">· {item}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="shrink-0 px-6 pb-5 pt-3">
        <button
          onClick={onClose}
          className="w-full py-2 rounded-lg bg-accent hover:bg-accent/80 text-white text-[11px] font-medium transition-colors"
        >
          Let&apos;s go
        </button>
      </div>
    </Dialog>
  )
}
