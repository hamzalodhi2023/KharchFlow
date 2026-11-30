import type { CSSProperties, ReactNode } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/empty-state'
import { cn } from '@/lib/cn'

interface ChartContainerProps {
  title: string
  description?: string
  action?: ReactNode
  isLoading?: boolean
  error?: unknown
  isEmpty?: boolean
  emptyTitle?: string
  emptyDescription?: string
  height?: number
  /** Let the card grow with its content on phones; `height` applies from `sm`. */
  growOnMobile?: boolean
  footer?: ReactNode
  className?: string
  children: ReactNode
}

/**
 * Shared frame for every chart so titles, spacing, loading skeletons and empty
 * states stay identical across the dashboard and analytics.
 */
export function ChartContainer({
  title,
  description,
  action,
  isLoading = false,
  error,
  isEmpty = false,
  emptyTitle = 'Nothing to chart yet',
  emptyDescription,
  height = 260,
  growOnMobile = false,
  footer,
  className,
  children,
}: ChartContainerProps) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader title={title} description={description} action={action} />
      <CardContent className="flex-1 pt-3">
        {isLoading ? (
          <Skeleton className="w-full" style={{ height }} />
        ) : error ? (
          <div className="flex items-center justify-center text-sm text-critical" style={{ height }}>
            Could not load this chart.
          </div>
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} className="py-8" />
        ) : (
          <div
            style={{ '--chart-height': `${height}px` } as CSSProperties}
            className={
              growOnMobile ? 'h-auto w-full sm:h-[var(--chart-height)]' : 'h-[var(--chart-height)] w-full'
            }
          >
            {children}
          </div>
        )}
        {footer ? <div className="mt-3">{footer}</div> : null}
      </CardContent>
    </Card>
  )
}
