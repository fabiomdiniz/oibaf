interface LedVuMeterProps {
  /** Normalized level 0..1 */
  level: number
  isActive?: boolean
  label?: string
}

const SEGMENTS = 14

export function LedVuMeter({ level, isActive = false, label = 'PEAK' }: LedVuMeterProps) {
  const litCount = isActive ? Math.max(1, Math.round(Math.min(1, level) * SEGMENTS)) : 0

  return (
    <div className="flex items-center gap-2.5" aria-hidden="true">
      <span className="font-mono text-xs font-bold tracking-wider text-[#CBD5E1] sm:text-sm">
        {label}
      </span>
      <div className="flex flex-1 items-center gap-[3px] rounded-md border border-[#2C3547] bg-[#090C12] px-2 py-1.5">
        {Array.from({ length: SEGMENTS }, (_, idx) => {
          const isLit = idx < litCount
          const color =
            idx >= 11 ? '#EF4444' : idx >= 8 ? '#F59E0B' : '#22C55E'
          return (
            <span
              key={idx}
              className="h-3 flex-1 rounded-[2px] transition-opacity duration-75 sm:h-3.5"
              style={{
                backgroundColor: isLit ? color : '#1E2534',
                boxShadow: isLit ? `0 0 6px ${color}` : 'none',
              }}
            />
          )
        })}
      </div>
    </div>
  )
}
