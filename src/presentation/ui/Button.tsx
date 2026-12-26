import { useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type Ref } from 'react'
import { LoaderCircle } from 'lucide-react'
import { buttonStyles, type ButtonSize, type ButtonVariant } from './buttonStyles'

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  /** Ignores clicks while the async `onClick` runs and shows `loading` meanwhile. Use on every submit. */
  singleFlight?: boolean
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>
  ref?: Ref<HTMLButtonElement>
}

export function Button({
  variant = 'soft',
  size = 'md',
  loading = false,
  singleFlight = false,
  className,
  children,
  disabled,
  type = 'button',
  onClick,
  ref,
  ...props
}: ButtonProps) {
  // The ref blocks a second click inside the same frame, before the `running` render lands.
  const inFlight = useRef(false)
  const [running, setRunning] = useState(false)
  const busy = loading || running

  async function click(event: MouseEvent<HTMLButtonElement>) {
    if (!singleFlight) return void onClick?.(event)
    if (inFlight.current) return
    inFlight.current = true
    setRunning(true)
    try {
      await onClick?.(event)
    } finally {
      inFlight.current = false
      setRunning(false)
    }
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={buttonStyles({ variant, size, className })}
      onClick={onClick ? (event) => void click(event) : undefined}
      {...props}
    >
      {busy && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  )
}
