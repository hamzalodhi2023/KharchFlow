import { ArrowLeftRight, Pencil, Trash2 } from 'lucide-react'
import type { TransactionWithRelations } from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CategoryBadge } from '@/components/common/category-badge'
import { formatDate } from '@/lib/dates'
import { useCurrency } from '@/hooks/use-currency'
import { cn } from '@/lib/cn'

interface TransactionCardProps {
  rows: TransactionWithRelations[]
  onEdit: (transaction: TransactionWithRelations) => void
  onDelete: (transaction: TransactionWithRelations) => void
}

/** Phones get cards instead of a horizontally scrolling table. */
export function TransactionCardList({ rows, onEdit, onDelete }: TransactionCardProps) {
  const { format } = useCurrency()

  return (
    <ul className="divide-y divide-line md:hidden">
      {rows.map((row) => (
        <li key={row.id} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{row.title}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {formatDate(row.transaction_date)} · {row.account?.name ?? 'No account'}
                {row.type === 'transfer' && row.transfer_account ? ` → ${row.transfer_account.name}` : ''}
              </p>
            </div>
            <p
              className={cn(
                'shrink-0 text-sm font-semibold tabular-nums',
                row.type === 'income' ? 'text-positive' : 'text-ink',
              )}
            >
              {row.type === 'income' ? '+' : row.type === 'expense' ? '−' : ''}
              {format(row.amount)}
            </p>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <Badge
                tone={row.type === 'income' ? 'positive' : row.type === 'expense' ? 'neutral' : 'brand'}
              >
                {row.type === 'transfer' ? <ArrowLeftRight className="size-3" aria-hidden="true" /> : null}
                {row.type === 'income' ? 'Income' : row.type === 'expense' ? 'Expense' : 'Transfer'}
              </Badge>
              {row.category ? (
                <CategoryBadge name={row.category.name} color={row.category.color} icon={row.category.icon} />
              ) : null}
            </div>

            <div className="flex shrink-0 gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onEdit(row)}
                aria-label={`Edit ${row.title}`}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onDelete(row)}
                aria-label={`Delete ${row.title}`}
                className="text-critical hover:bg-critical-soft"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}
