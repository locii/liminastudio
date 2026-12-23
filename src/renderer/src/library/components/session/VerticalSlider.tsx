import { useRef } from 'react'

// --- Bipolar vertical slider for the Feel EQ (pointer-driven) --------------
// value ∈ [-1, 1]; center (0) = off. Fill runs from the center line to the
// handle: up = boost, down = cut. Snaps to center near the middle.
export function VerticalSlider({ value, color, onChange }: {
  value: number
  color: string
  onChange: (v: number) => void
}): JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const start = (e: React.PointerEvent): void => {
    e.preventDefault()
    const rect = ref.current?.getBoundingClientRect()
    if (!rect || rect.height === 0) return
    const val = (cy: number): number => {
      let v = 1 - 2 * ((cy - rect.top) / rect.height)
      v = Math.max(-1, Math.min(1, v))
      return Math.abs(v) < 0.06 ? 0 : v
    }
    onChange(val(e.clientY))
    const move = (ev: PointerEvent): void => onChange(val(ev.clientY))
    const up = (): void => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const posPct = ((value + 1) / 2) * 100 // handle height from the bottom
  const fillBottom = Math.min(posPct, 50)
  const fillHeight = Math.abs(posPct - 50)
  return (
    <div ref={ref} onPointerDown={start} className="relative flex-1 min-h-0 overflow-hidden border rounded cursor-pointer select-none w-7 bg-surface-base border-surface-border touch-none">
      <div className="absolute inset-x-0 h-px bg-surface-border" style={{ bottom: '50%' }} />
      <div className="absolute inset-x-0" style={{ bottom: `${fillBottom}%`, height: `${fillHeight}%`, background: color, opacity: value >= 0 ? 0.9 : 0.5 }} />
      <div className="absolute inset-x-0 h-[2px]" style={{ bottom: `calc(${posPct}% - 1px)`, background: value === 0 ? '#6b6488' : '#fff' }} />
    </div>
  )
}
