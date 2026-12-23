import { GRIP_PX } from '../../lib/fileColumns'

/** The gap between columns. In the header it is also the resize handle. */
export function GripSpacer({
  onGripMouseDown,
}: {
  onGripMouseDown?: (e: React.MouseEvent) => void
}): JSX.Element {
  const interactive = onGripMouseDown !== undefined
  return (
    <div className="shrink-0 flex justify-center items-stretch -my-[1px]" style={{ width: GRIP_PX }}>
      {interactive ? (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize column"
          tabIndex={-1}
          className="min-w-[5px] max-w-full flex-1 self-stretch cursor-col-resize rounded-full bg-transparent hover:bg-accent/60 active:bg-accent"
          onMouseDown={onGripMouseDown}
        />
      ) : (
        <div className="self-stretch w-px opacity-0 pointer-events-none shrink-0" aria-hidden />
      )}
    </div>
  )
}
