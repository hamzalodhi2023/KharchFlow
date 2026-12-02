import { Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'

export function BrandMark({ className }: { className?: string }) {
  return (
    <Wallet
      className={cn('size-8 fill-brand', className)}
      aria-hidden="true"
    />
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
      <Wallet
        className={cn('size-4 me-1', 'fill-brand')}
        aria-hidden="true"
      />
      {showWordmark ? (
        <span className={cn('text-lg tracking-tight', wordmarkClassName)}>KharchFlow</span>
      ) : null}
    </Link>
  )
}
