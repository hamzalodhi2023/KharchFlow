import { cn } from '@/lib/cn'

interface ProgressProps {
  value: number
  tone?: 'brand' | 'positive' | 'caution' | 'critical'
  className?: string
  label?: string
}

const tones = {
  brand: 'bg-brand',
  positive: 'bg-positive',
  caution: 'bg-caution',
  critical: 'bg-critical',
}

/** Accessible determinate progress bar. Values above 100 are clamped visually. */
export function Progress({ value, tone = 'brand', className, label }: ProgressProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return (
    <div
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-line', className)}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={cn('h-full rounded-full transition-all duration-500', tones[tone])}
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
}
