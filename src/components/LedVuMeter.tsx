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
    <div className="flex items-center gap-2" aria-hidden="true">
      <span className="font-mono text-[10px] font-bold tracking-wider text-[#94A3B8]">{label}</span>
      <div className="flex flex-1 items-center gap-[3px] rounded bg-[#090C12] px-1.5 py-1 border border-[#2C3547]">
        {Array.from({ length: SEGMENTS }, (_, idx) => {
          const isLit = idx < litCount
          const color =
            idx >= 11 ? '#EF4444' : idx >= 8 ? '#F59E0B' : '#22C55E'
          return (
            <span
              key={idx}
              className="h-2.5 flex-1 rounded-[2px] transition-opacity duration-75"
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
