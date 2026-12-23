import type { RefObject } from 'react'
import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'

export interface TourStep {
  id: string
  title: string
  body: string
  /** CSS selector of the element to point at. */
  target?: string
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'center'
  /** Cut a hole in the backdrop around the target. */
  spotlight?: boolean
}

interface Rect { top: number; left: number; width: number; height: number }

function getTargetRect(selector: string): Rect | null {
  const el = document.querySelector(selector)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { top: r.top, left: r.left, width: r.width, height: r.height }
}

const PAD = 14

function TooltipBox({
  step,
  targetRect,
  stepIndex,
  total,
  onNext,
  onPrev,
  onSkip,
  boxRef,
}: {
  step: TourStep
  targetRect: Rect | null
  stepIndex: number
  total: number
  onNext: () => void
  onPrev: () => void
  onSkip: () => void
  boxRef: RefObject<HTMLDivElement>
}): JSX.Element {
  const isFirst = stepIndex === 0
  const isLast = stepIndex === total - 1
  const placement = step.placement ?? 'bottom'

  let style: React.CSSProperties = {}

  if (placement === 'center' || !targetRect) {
    style = { position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 400 }
  } else {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const BOX_W = 340
    const BOX_H = 200

    if (placement === 'bottom') {
      let left = targetRect.left + targetRect.width / 2 - BOX_W / 2
      left = Math.max(PAD, Math.min(vw - BOX_W - PAD, left))
      style = { position: 'fixed', top: targetRect.top + targetRect.height + PAD, left, width: BOX_W }
    } else if (placement === 'top') {
      let left = targetRect.left + targetRect.width / 2 - BOX_W / 2
      left = Math.max(PAD, Math.min(vw - BOX_W - PAD, left))
      style = { position: 'fixed', top: targetRect.top - BOX_H - PAD, left, width: BOX_W }
    } else if (placement === 'right') {
      let top = targetRect.top + targetRect.height / 2 - BOX_H / 2
      top = Math.max(PAD, Math.min(vh - BOX_H - PAD, top))
      style = { position: 'fixed', top, left: targetRect.left + targetRect.width + PAD, width: BOX_W }
    } else if (placement === 'left') {
      let top = targetRect.top + targetRect.height / 2 - BOX_H / 2
      top = Math.max(PAD, Math.min(vh - BOX_H - PAD, top))
      style = { position: 'fixed', top, left: targetRect.left - BOX_W - PAD, width: BOX_W }
    }
  }

  return (
    <div
      ref={boxRef}
      style={{ ...style, zIndex: 10001 }}
      className="flex flex-col gap-3 p-4 border rounded-lg shadow-2xl bg-surface-panel border-accent/60"
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-gray-500 font-mono tabular-nums">{stepIndex + 1} / {total}</span>
        <button type="button" onClick={onSkip} className="text-[10px] text-gray-500 hover:text-gray-300 transition-colors">
          Skip tour
        </button>
      </div>

      {/* Progress bar */}
      <div className="flex gap-1">
        {Array.from({ length: total }).map((_, i) => (
          <div
            key={i}
            className={`h-0.5 flex-1 rounded-full transition-colors ${i <= stepIndex ? 'bg-accent' : 'bg-surface-hover'}`}
          />
        ))}
      </div>

      <div>
        <h3 className="mb-1 text-sm font-semibold text-gray-100">{step.title}</h3>
        <p className="text-xs leading-relaxed text-gray-400">{step.body}</p>
      </div>

      <div className="flex justify-end gap-2">
        {!isFirst && (
          <button
            type="button"
            onClick={onPrev}
            className="px-3 text-xs text-gray-400 transition-colors rounded h-7 hover:text-gray-200 bg-surface-hover"
          >
            Back
          </button>
        )}
        <button
          type="button"
          onClick={onNext}
          className="px-4 text-xs font-medium text-white transition-colors rounded h-7 bg-accent hover:bg-accent/80"
        >
          {isLast ? 'Done' : 'Next →'}
        </button>
      </div>
    </div>
  )
}

interface Props {
  onClose: () => void
  steps: TourStep[]
}

export function GuidedTour({ onClose, steps }: Props): JSX.Element {
  const [stepIndex, setStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<Rect | null>(null)
  const rafRef = useRef<number | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  const step = steps[stepIndex]

  const updateRect = useCallback(() => {
    if (step.target) {
      setTargetRect(getTargetRect(step.target))
    } else {
      setTargetRect(null)
    }
  }, [step.target])

  useEffect(() => {
    updateRect()
    window.addEventListener('resize', updateRect)
    return () => window.removeEventListener('resize', updateRect)
  }, [updateRect])

  // Poll for target in case it isn't mounted yet
  useEffect(() => {
    if (!step.target) return
    let tries = 0
    const poll = (): void => {
      const rect = getTargetRect(step.target!)
      if (rect) { setTargetRect(rect); return }
      if (tries++ < 20) rafRef.current = requestAnimationFrame(poll)
    }
    rafRef.current = requestAnimationFrame(poll)
    return () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current) }
  }, [step.target])

  const handleNext = useCallback(() => {
    if (stepIndex >= steps.length - 1) { onClose(); return }
    setStepIndex((i) => i + 1)
  }, [stepIndex, onClose, steps.length])

  const handlePrev = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1))
  }, [])

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') handleNext()
    if (e.key === 'Enter') {
      // A focused tour button handles Enter itself; anything else behind the
      // tour, like the "?" that opened it, must not be pressed.
      if (boxRef.current?.contains(document.activeElement)) return
      e.preventDefault()
      handleNext()
    }
    if (e.key === 'ArrowLeft') handlePrev()
    if (e.key === 'Escape') onClose()
  }, [handleNext, handlePrev, onClose])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  const vw = window.innerWidth
  const vh = window.innerHeight

  const spotlight = step.spotlight && targetRect
  const sp = spotlight ? {
    x: Math.max(0, targetRect.left - PAD),
    y: Math.max(0, targetRect.top - PAD),
    w: targetRect.width + PAD * 2,
    h: targetRect.height + PAD * 2,
    r: 6,
  } : null

  return createPortal(
    <>
      <svg
        style={{ position: 'fixed', inset: 0, zIndex: 10000, pointerEvents: 'all' }}
        width={vw}
        height={vh}
        onClick={handleNext}
      >
        <defs>
          {sp && (
            <mask id="tour-mask">
              <rect width={vw} height={vh} fill="white" />
              <rect x={sp.x} y={sp.y} width={sp.w} height={sp.h} rx={sp.r} fill="black" />
            </mask>
          )}
        </defs>
        <rect
          width={vw}
          height={vh}
          fill="rgba(0,0,0,0.60)"
          mask={sp ? 'url(#tour-mask)' : undefined}
        />
        {sp && (
          <rect
            x={sp.x} y={sp.y} width={sp.w} height={sp.h} rx={sp.r}
            fill="none" stroke="#6366f1" strokeWidth="1.5" strokeDasharray="4 3"
          />
        )}
      </svg>

      <TooltipBox
        step={step}
        targetRect={targetRect}
        stepIndex={stepIndex}
        total={steps.length}
        onNext={handleNext}
        onPrev={handlePrev}
        onSkip={onClose}
        boxRef={boxRef}
      />
    </>,
    document.body
  )
}
