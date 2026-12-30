import { getContrastTextForColor, getInitials } from '../lib/wordBank'

interface PlayerAvatarProps {
  name: string
  color: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES = {
  xs: 'h-7 w-7 text-[10px] border-2',
  sm: 'h-9 w-9 text-xs border-2',
  md: 'h-11 w-11 text-sm border-[2.5px]',
  lg: 'h-16 w-16 text-xl border-[3px]',
}

export function PlayerAvatar({
  name,
  color,
  size = 'md',
  className = '',
}: PlayerAvatarProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-[#15141A] font-display select-none ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: color,
        color: getContrastTextForColor(color),
        boxShadow: '2px 2px 0 #15141A',
      }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  )
}
