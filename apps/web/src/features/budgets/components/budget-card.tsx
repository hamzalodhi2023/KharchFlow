import { AlertTriangle, Pencil, Trash2 } from 'lucide-react'
import type { BudgetProgress } from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { CategoryBadge } from '@/components/common/category-badge'
import { formatRangeLabel } from '@/lib/dates'
import { percentLabel, usedPercent } from '@/lib/money'
import { useCurrency } from '@/hooks/use-currency'

interface BudgetCardProps {
  budget: BudgetProgress
  onEdit: (budget: BudgetProgress) => void
  onDelete: (budget: BudgetProgress) => void
}

export function BudgetCard({ budget, onEdit, onDelete }: BudgetCardProps) {
  const { format } = useCurrency()
  const usage = usedPercent(budget.spent, budget.amount)
  const tone = budget.is_overspent ? 'critical' : usage > 80 ? 'caution' : 'brand'

  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-ink">{budget.name}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {budget.category_name ? (
                <CategoryBadge
                  name={budget.category_name}
                  color={budget.category_color}
                  icon={budget.category_icon}
                />
              ) : (
                <Badge tone="brand">All spending</Badge>
              )}
              {budget.is_current ? <Badge tone="positive">Active</Badge> : null}
              {budget.is_overspent ? (
                <Badge tone="critical">
                  <AlertTriangle className="size-3" aria-hidden="true" />
                  Over budget
                </Badge>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 gap-0.5">
            <Button variant="ghost" size="icon" onClick={() => onEdit(budget)} aria-label={`Edit ${budget.name}`}>
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onDelete(budget)}
              aria-label={`Delete ${budget.name}`}
              className="text-critical hover:bg-critical-soft"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-semibold tabular-nums text-ink">{format(budget.spent)}</span>
            <span className="text-xs text-ink-muted">of {format(budget.amount)}</span>
          </div>
          <Progress value={usage} tone={tone} className="mt-2" label={`${budget.name} used`} />
          <div className="mt-1.5 flex items-center justify-between text-xs">
            <span className={budget.is_overspent ? 'font-medium text-critical' : 'text-ink-muted'}>
              {budget.is_overspent
                ? `${format(Math.abs(budget.remaining))} over`
                : `${format(budget.remaining)} remaining`}
            </span>
            <span className="tabular-nums text-ink-muted">{percentLabel(usage)}</span>
          </div>
        </div>

        <p className="text-xs text-ink-subtle">
          {formatRangeLabel(budget.start_date, budget.end_date)}
        </p>
      </CardContent>
    </Card>
  )
}
