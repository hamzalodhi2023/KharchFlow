import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 ' +
  'disabled:pointer-events-none disabled:opacity-55 focus-visible:outline-none ' +
  'focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 ' +
  'focus-visible:ring-offset-canvas whitespace-nowrap select-none'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-brand-ink shadow-sm hover:bg-brand/90 active:bg-brand/80',
  secondary: 'bg-brand-soft text-brand hover:bg-brand-soft/70',
  outline: 'border border-line-strong bg-surface text-ink hover:bg-canvas',
  ghost: 'text-ink-muted hover:bg-canvas hover:text-ink',
  danger: 'bg-critical text-white shadow-sm hover:bg-critical/90',
}

// Touch targets are 40px on phones (comfortable to tap) and tighten to the
// original desktop heights from the `sm` breakpoint.
const sizes: Record<ButtonSize, string> = {
  sm: 'h-10 px-3 text-sm sm:h-9',
  md: 'h-11 px-4 text-sm sm:h-10',
  lg: 'h-12 px-5 text-base sm:h-11',
  icon: 'h-10 w-10 sm:h-9 sm:w-9',
}

export function buttonStyles(options: {
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
} = {}): string {
  const { variant = 'primary', size = 'md', className } = options
  return cn(base, variants[variant], sizes[size], className)
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  isLoading?: boolean
  leftIcon?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', isLoading = false, leftIcon, children, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonStyles({ variant, size, className })}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : leftIcon}
      {children}
    </button>
  )
})
