import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PiggyBank, Plus } from 'lucide-react'
import type { BudgetProgress } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageLoading } from '@/components/common/loading-state'
import { PageHeader } from '@/components/layout/page-header'
import { useI18n } from '@/i18n'
import { describeError } from '@/lib/errors'
import { todayIso } from '@/lib/dates'
import { percentLabel, sumMoney, usedPercent } from '@/lib/money'
import { useCurrency } from '@/hooks/use-currency'
import { BudgetAlertList } from '@/features/alerts/budget-alert-list'
import { useBudgetAlerts } from '@/features/alerts/use-budget-alerts'
import { BudgetCard } from './components/budget-card'
import { BudgetForm } from './components/budget-form'
import { useBudgetProgress, useDeleteBudget } from './hooks'

export function BudgetsPage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: budgets, isLoading, isError, error, refetch } = useBudgetProgress()
  const deleteBudget = useDeleteBudget()
  const alerts = useBudgetAlerts()
  const { format } = useCurrency()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<BudgetProgress | null>(null)
  const [deleting, setDeleting] = useState<BudgetProgress | null>(null)

  useEffect(() => {
    if (searchParams.get('new') !== '1') return
    setEditing(null)
    setFormOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const today = todayIso()
  const { active, upcoming, past } = useMemo(() => {
    const rows = budgets ?? []
    return {
      active: rows.filter((budget) => budget.start_date <= today && budget.end_date >= today),
      upcoming: rows.filter((budget) => budget.start_date > today),
      past: rows.filter((budget) => budget.end_date < today),
    }
  }, [budgets, today])

  const activeTotal = sumMoney(active.map((budget) => budget.amount))
  const activeSpent = sumMoney(active.map((budget) => budget.spent))

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteBudget.mutateAsync(deleting.budget_id)
      toast.success('Budget deleted')
      setDeleting(null)
    } catch (deleteError) {
      toast.error(describeError(deleteError, 'Could not delete the budget.'))
    }
  }

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.budgets')}
        description="Limits per category, recalculated from your recorded spending."
        actions={
          <Button leftIcon={<Plus className="size-4" />} onClick={openCreate}>
            New budget
          </Button>
        }
      />

      {isLoading ? (
        <PageLoading cards={4} rows={2} />
      ) : isError ? (
        <ErrorState error={error} title="Could not load budgets" onRetry={() => void refetch()} />
      ) : (budgets ?? []).length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState
            title="No budgets yet"
            description="Create a monthly budget for a category you want to keep an eye on. Spend is tracked from the transactions you record."
            icon={PiggyBank}
            action={
              <Button leftIcon={<Plus className="size-4" />} onClick={openCreate}>
                Create budget
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Active budgets</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-ink">
                {format(activeSpent)} <span className="text-sm font-normal text-ink-muted">of {format(activeTotal)}</span>
              </p>
            </div>
            <div className="text-sm text-ink-muted">
              {active.length === 0
                ? 'No budget covers today.'
                : `${percentLabel(usedPercent(activeSpent, activeTotal))} of the planned total used`}
            </div>
          </Card>

          <BudgetAlertList alerts={alerts} />

          {active.length > 0 ? (
            <section aria-labelledby="active-budgets">
              <h2 id="active-budgets" className="mb-3 text-sm font-semibold text-ink">
                Active
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {active.map((budget) => (
                  <BudgetCard
                    key={budget.budget_id}
                    budget={budget}
                    onEdit={(value) => {
                      setEditing(value)
                      setFormOpen(true)
                    }}
                    onDelete={setDeleting}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {upcoming.length > 0 ? (
            <section aria-labelledby="upcoming-budgets">
              <h2 id="upcoming-budgets" className="mb-3 text-sm font-semibold text-ink">
                Upcoming
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {upcoming.map((budget) => (
                  <BudgetCard
                    key={budget.budget_id}
                    budget={budget}
                    onEdit={(value) => {
                      setEditing(value)
                      setFormOpen(true)
                    }}
                    onDelete={setDeleting}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {past.length > 0 ? (
            <section aria-labelledby="past-budgets">
              <h2 id="past-budgets" className="mb-3 text-sm font-semibold text-ink">
                Finished
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {past.map((budget) => (
                  <BudgetCard
                    key={budget.budget_id}
                    budget={budget}
                    onEdit={(value) => {
                      setEditing(value)
                      setFormOpen(true)
                    }}
                    onDelete={setDeleting}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}

      <BudgetForm
        open={formOpen}
        budget={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete budget?"
        description={
          <>
            <span className="font-medium text-ink">{deleting?.name}</span> will be removed. Transactions are
            not changed; only the budget limit disappears.
          </>
        }
        confirmLabel="Delete budget"
        isPending={deleteBudget.isPending}
        onConfirm={handleDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
