import { cn } from '@/lib/cn'

export type ButtonVariant = 'accent' | 'ink' | 'outline' | 'soft' | 'card' | 'ghost' | 'onInk' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon-sm' | 'icon' | 'icon-lg'

const VARIANT: Record<ButtonVariant, string> = {
  /** Solid red, the one primary action per region. */
  accent: 'bg-accent text-white hover:bg-accent-dark',
  ink: 'bg-invert text-on-invert hover:opacity-90',
  outline: 'border border-line-strong bg-card text-fg hover:bg-raised',
  soft: 'bg-raised text-fg hover:bg-control',
  /** On the canvas, beside cards. */
  card: 'bg-card text-fg shadow-card hover:bg-raised',
  ghost: 'text-muted hover:bg-raised hover:text-fg',
  onInk: 'bg-white/10 text-white hover:bg-white/20',
  danger: 'bg-danger-soft text-danger hover:bg-danger hover:text-white',
}

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 rounded-lg px-3 text-xs md:h-8',
  md: 'h-11 gap-2 rounded-lg px-4 text-sm md:h-10',
  lg: 'h-12 gap-2 rounded-lg px-6 text-base',
  'icon-sm': 'size-9 rounded-lg md:size-8',
  icon: 'size-11 rounded-lg md:size-10',
  'icon-lg': 'size-11 rounded-full',
}

/** Button classes for elements that are not buttons, such as a router `Link`. */
export function buttonStyles({
  variant = 'soft',
  size = 'md',
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center font-semibold whitespace-nowrap transition-[color,background-color,opacity,scale] select-none active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50',
    VARIANT[variant],
    SIZE[size],
    className,
  )
}
