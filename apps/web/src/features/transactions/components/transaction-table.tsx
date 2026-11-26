import { ArrowLeftRight, Pencil, Trash2 } from 'lucide-react'
import type { TransactionWithRelations } from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CategoryBadge } from '@/components/common/category-badge'
import { formatDate } from '@/lib/dates'
import { useCurrency } from '@/hooks/use-currency'
import { cn } from '@/lib/cn'

interface TransactionTableProps {
  rows: TransactionWithRelations[]
  onEdit: (transaction: TransactionWithRelations) => void
  onDelete: (transaction: TransactionWithRelations) => void
}

const TYPE_LABEL: Record<TransactionWithRelations['type'], string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
}

export function TransactionTable({ rows, onEdit, onDelete }: TransactionTableProps) {
  const { format } = useCurrency()

  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <caption className="sr-only">Transactions</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
            <th scope="col" className="px-4 py-2.5 font-medium">Date</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Transaction</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Type</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Account</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Amount</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line/70 last:border-0 hover:bg-canvas/60">
              <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{formatDate(row.transaction_date)}</td>
              <td className="px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{row.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {row.category ? (
                      <CategoryBadge name={row.category.name} color={row.category.color} icon={row.category.icon} />
                    ) : null}
                    {row.description ? (
                      <span className="truncate text-xs text-ink-subtle">{row.description}</span>
                    ) : null}
                  </div>
                </div>
              </td>
              <td className="px-4 py-3">
                <Badge
                  tone={row.type === 'income' ? 'positive' : row.type === 'expense' ? 'neutral' : 'brand'}
                >
                  {row.type === 'transfer' ? (
                    <ArrowLeftRight className="size-3" aria-hidden="true" />
                  ) : null}
                  {TYPE_LABEL[row.type]}
                </Badge>
              </td>
              <td className="px-4 py-3 text-ink-muted">
                <span className="block max-w-40 truncate">{row.account?.name ?? '—'}</span>
                {row.type === 'transfer' && row.transfer_account ? (
                  <span className="block max-w-40 truncate text-xs text-ink-subtle">
                    → {row.transfer_account.name}
                  </span>
                ) : null}
              </td>
              <td
                className={cn(
                  'whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums',
                  row.type === 'income' ? 'text-positive' : 'text-ink',
                )}
              >
                {row.type === 'income' ? '+' : row.type === 'expense' ? '−' : ''}
                {format(row.amount)}
              </td>
              <td className="px-4 py-3">
                <div className="flex justify-end gap-1">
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
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
