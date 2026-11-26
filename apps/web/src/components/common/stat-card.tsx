import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/cn'

type StatTone = 'brand' | 'positive' | 'critical' | 'neutral' | 'caution'

const toneStyles: Record<StatTone, { icon: string; value: string }> = {
  brand: { icon: 'bg-brand-soft text-brand', value: 'text-ink' },
  positive: { icon: 'bg-positive-soft text-positive', value: 'text-positive' },
  critical: { icon: 'bg-critical-soft text-critical', value: 'text-critical' },
  caution: { icon: 'bg-caution-soft text-caution', value: 'text-ink' },
  neutral: { icon: 'bg-canvas text-ink-muted', value: 'text-ink' },
}

interface StatCardProps {
  label: string
  value: string
  hint?: ReactNode
  icon?: LucideIcon
  tone?: StatTone
  isLoading?: boolean
  className?: string
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'brand',
  isLoading = false,
  className,
}: StatCardProps) {
  const styles = toneStyles[tone]
  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardContent className="flex items-start justify-between gap-3 pt-5">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
          {isLoading ? (
            <Skeleton className="mt-2 h-7 w-28" />
          ) : (
            <p className={cn('mt-1.5 truncate text-2xl font-semibold tabular-nums', styles.value)} title={value}>
              {value}
            </p>
          )}
          {hint ? <div className="mt-1 text-xs text-ink-muted">{hint}</div> : null}
        </div>
        {Icon ? (
          <span className={cn('shrink-0 rounded-xl p-2.5', styles.icon)}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
        ) : null}
      </CardContent>
    </Card>
  )
}
