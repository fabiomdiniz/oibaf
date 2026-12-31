interface WaveformBarsProps {
  bars: number[]
  /** 0..1 playback progress */
  progress?: number
  /** When playing reversed audio, highlight sweeps right-to-left */
  direction?: 'forward' | 'reverse'
  accentColor?: string
  inactiveColor?: string
  heightClass?: string
  isLive?: boolean
}

export function WaveformBars({
  bars,
  progress = 0,
  direction = 'forward',
  accentColor = '#F25C22',
  inactiveColor = '#323B4E',
  heightClass = 'h-9',
  isLive = false,
}: WaveformBarsProps) {
  const count = bars.length
  const activeCount = progress > 0 ? Math.ceil(progress * count) : 0

  return (
    <div
      className={`flex w-full items-center justify-between gap-[2px] ${heightClass}`}
      aria-hidden="true"
    >
      {bars.map((value, idx) => {
        const clamped = Math.max(0.1, Math.min(1, value))
        const isPlayed = isLive
          ? true
          : direction === 'forward'
            ? idx < activeCount
            : idx >= count - activeCount

        return (
          <div
            key={idx}
            className="flex-1 rounded-[1.5px] transition-colors duration-75"
            style={{
              height: `${Math.round(clamped * 100)}%`,
              backgroundColor: isPlayed ? accentColor : inactiveColor,
              transition: isLive ? 'height 55ms ease-out' : undefined,
            }}
          />
        )
      })}
    </div>
  )
}
