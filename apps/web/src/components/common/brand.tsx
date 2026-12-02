import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-brand" />
      <path
        d="M11 10.5V21.5M11 16L21 10.5M11 16L21 21.5"
        className="stroke-brand-ink"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  )
}

interface BrandProps {
  to?: string
  className?: string
  showWordmark?: boolean
  /** Lets tight layouts (the mobile top bar) hide the wordmark without losing the link label. */
  wordmarkClassName?: string
}

export function Brand({
  to = '/',
  className,
  showWordmark = true,
  wordmarkClassName,
}: BrandProps) {
  return (
    <Link
      to={to}
      className={cn('inline-flex items-center gap-2 rounded-lg font-semibold text-ink', className)}
      aria-label="KharchFlow home"
    >
      <BrandMark />
      {showWordmark ? (
        <span className={cn('text-lg tracking-tight', wordmarkClassName)}>KharchFlow</span>
      ) : null}
    </Link>
  )
}
