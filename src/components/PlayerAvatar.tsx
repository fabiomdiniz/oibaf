import { getContrastTextForColor, getInitials } from '../lib/wordBank'

interface PlayerAvatarProps {
  name: string
  color: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
}

export function PlayerAvatar({
  name,
  color,
  size = 'md',
  className = '',
}: PlayerAvatarProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-md border border-[#0F172A]/60 font-display font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] select-none ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: color,
        color: getContrastTextForColor(color),
      }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  )
}
