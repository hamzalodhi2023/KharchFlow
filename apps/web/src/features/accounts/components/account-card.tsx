import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2, Wallet } from 'lucide-react'
import { ACCOUNT_TYPE_LABELS, type AccountBalance } from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useCurrency } from '@/hooks/use-currency'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/cn'

interface AccountCardProps {
  account: AccountBalance
  onEdit: (account: AccountBalance) => void
  onDelete: (account: AccountBalance) => void
}

export function AccountCard({ account, onEdit, onDelete }: AccountCardProps) {
  const { format } = useCurrency()
  const isNegative = account.current_balance < 0

  return (
    <Card className="group">
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="rounded-xl bg-brand-soft p-2 text-brand">
              <Wallet className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-ink">{account.name}</h3>
              <p className="text-xs text-ink-subtle">{ACCOUNT_TYPE_LABELS[account.account_type]}</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-0.5">
            <Button variant="ghost" size="icon" onClick={() => onEdit(account)} aria-label={`Edit ${account.name}`}>
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onDelete(account)}
              aria-label={`Delete ${account.name}`}
              className="text-critical hover:bg-critical-soft"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div>
          <p className="text-xs text-ink-muted">Current balance</p>
          <p
            className={cn(
              'text-xl font-semibold tabular-nums',
              isNegative ? 'text-critical' : 'text-ink',
            )}
          >
            {format(account.current_balance)}
          </p>
          <p className="text-xs text-ink-subtle">
            Opening {format(account.opening_balance)} on {formatDate(account.opening_date)}
          </p>
          <p className="text-xs text-ink-subtle">{account.currency}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Badge tone="positive">
            <ArrowDownLeft className="size-3" aria-hidden="true" />
            {format(account.income_total)}
          </Badge>
          <Badge tone="neutral">
            <ArrowUpRight className="size-3" aria-hidden="true" />
            {format(account.expense_total)}
          </Badge>
          {account.transaction_count > 0 ? (
            <Badge tone="neutral">{account.transaction_count} records</Badge>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
