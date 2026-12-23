/** Progress of reading files ahead of playback: a thin strip under the transport bar. */
export function WarmupBar({ warmup }: { warmup: { done: number; total: number } }): JSX.Element {
  return (
    <div className="flex overflow-hidden relative gap-3 items-center h-5 border-b shrink-0 bg-surface-panel border-surface-border">
      <div
        className="absolute inset-y-0 left-0 transition-all duration-300 bg-accent/30"
        style={{ width: `${Math.round((warmup.done / warmup.total) * 100)}%` }}
      />
      <div
        className="absolute inset-y-0 left-0 w-px transition-all duration-300 bg-accent"
        style={{ left: `${Math.round((warmup.done / warmup.total) * 100)}%` }}
      />
      <span className="text-[10px] text-gray-500 tabular-nums shrink-0 relative pl-[10px]">
        {warmup.done < warmup.total
          ? `Buffering ${warmup.done} / ${warmup.total} files`
          : 'Ready'}
      </span>
    </div>
  )
}
