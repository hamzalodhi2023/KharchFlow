import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, PiggyBank, Plus, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { BudgetProgress } from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { buttonStyles } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { ChartContainer } from '@/components/charts/chart-container'
import { CategoryBadge } from '@/components/common/category-badge'
import { EmptyState } from '@/components/common/empty-state'
import { PageLoading } from '@/components/common/loading-state'
import { ErrorState } from '@/components/common/error-state'
import { StatCard } from '@/components/common/stat-card'
import { PageHeader } from '@/components/layout/page-header'
import { useAccountBalances } from '@/features/accounts/hooks'
import { useBudgetProgress } from '@/features/budgets/hooks'
import { useCategoryBreakdown, useFinancialSummary, useMonthlyTrends, useTotalBalance } from '@/features/analytics/hooks'
import { useRecentTransactions } from '@/features/transactions/hooks'
import { formatDate, formatMonth, currentMonthBounds, todayIso } from '@/lib/dates'
import { percentLabel, sumMoney, usedPercent } from '@/lib/money'
import { useCurrency } from '@/hooks/use-currency'
import { useI18n } from '@/i18n'
import { ACCOUNT_TYPE_LABELS } from '@spendwise/shared'
import { CategoryDonut } from './components/category-donut'
import { IncomeExpenseChart } from './components/income-expense-chart'

function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

function currentBudgets(budgets: BudgetProgress[]): BudgetProgress[] {
  const today = todayIso()
  return budgets.filter((budget) => budget.start_date <= today && budget.end_date >= today)
}

export function DashboardPage() {
  const month = currentMonthBounds()
  const { format, formatCompact } = useCurrency()
  const { t } = useI18n()

  const summary = useFinancialSummary(month.start, month.end)
  const balance = useTotalBalance()
  const accounts = useAccountBalances()
  const trends = useMonthlyTrends(6)
  const breakdown = useCategoryBreakdown(month.start, month.end, 'expense')
  const budgets = useBudgetProgress()
  const recent = useRecentTransactions(5)

  const activeBudgets = currentBudgets(budgets.data ?? [])
  const budgetTotal = sumMoney(activeBudgets.map((budget) => budget.amount))
  const budgetSpent = sumMoney(activeBudgets.map((budget) => budget.spent))
  const budgetUsage = usedPercent(budgetSpent, budgetTotal)

  const isLoading =
    summary.isLoading || balance.isLoading || accounts.isLoading || trends.isLoading || breakdown.isLoading

  if (isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t('dashboard.title')}
          description={t('dashboard.description', { month: formatMonth(month.start) })}
        />
        <PageLoading cards={4} rows={4} />
      </div>
    )
  }

  if (summary.isError && balance.isError && accounts.isError) {
    return (
      <div className="space-y-5">
        <PageHeader title={t('dashboard.title')} />
        <ErrorState
          title="Could not load your dashboard"
          error={summary.error ?? balance.error ?? accounts.error}
          onRetry={() => {
            void summary.refetch()
            void balance.refetch()
            void accounts.refetch()
          }}
        />
      </div>
    )
  }

  const accountList = accounts.data ?? []
  const hasAccounts = accountList.length > 0
  const summaryData = summary.data
  // Opening balances are shown on their own line and never mixed into income.
  const openingTotal = sumMoney(accountList.map((account) => account.opening_balance))

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('dashboard.title')}
        description={t('dashboard.description', { month: formatMonth(month.start) })}
        actions={
          <>
            <Link to="/reports" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              {t('nav.reports')}
            </Link>
            <Link to="/transactions?new=1" className={buttonStyles({ size: 'sm' })}>
              <Plus className="size-4" aria-hidden="true" />
              {t('topbar.newTransaction')}
            </Link>
          </>
        }
      />

      {!hasAccounts ? (
        <Card className="border-brand/25 bg-brand-soft/40">
          <CardContent className="flex flex-col items-start justify-between gap-3 pt-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-semibold text-ink">Start with your first account</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Add cash, a bank account or a wallet with its opening balance. Balances and analytics
                build from there.
              </p>
            </div>
            <Link to="/accounts?new=1" className={buttonStyles({ size: 'sm' })}>
              Add account
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {hasAccounts ? (
        <Card>
          <CardHeader
            title={t('dashboard.openingBalance')}
            description={t('dashboard.openingBalanceDesc')}
            action={<Badge tone="neutral">{t('dashboard.notIncome')}</Badge>}
          />
          <CardContent className="grid gap-4 pt-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:items-center">
            <div className="min-w-0">
              <p className="truncate text-2xl font-semibold tabular-nums text-ink selectable" title={format(openingTotal)}>
                {format(openingTotal)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Kept separate from income, expenses and savings. A current balance is the opening
                balance plus every movement dated on or after the opening date — so it is never counted
                twice.
              </p>
            </div>
            <ul className="divide-y divide-line sm:border-s sm:border-line sm:ps-4">
              {accountList.slice(0, 4).map((account) => (
                <li key={account.account_id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{account.name}</p>
                    <p className="text-xs text-ink-subtle">
                      {t('dashboard.openingOn', { date: formatDate(account.opening_date) })}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                    {format(account.opening_balance)}
                  </span>
                </li>
              ))}
              {accountList.length > 4 ? (
                <li className="py-2 text-xs text-ink-subtle">
                  and {accountList.length - 4} more {accountList.length - 4 === 1 ? 'account' : 'accounts'}
                </li>
              ) : null}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('dashboard.totalBalance')}
          value={format(balance.data ?? 0)}
          hint={`${accountList.length} ${accountList.length === 1 ? 'account' : 'accounts'}`}
          icon={Wallet}
          tone="brand"
        />
        <StatCard
          label={t('dashboard.incomeThisMonth')}
          value={format(summaryData?.total_income ?? 0)}
          hint={countLabel(summaryData?.income_count ?? 0, 'transaction')}
          icon={ArrowDownLeft}
          tone="positive"
        />
        <StatCard
          label={t('dashboard.expensesThisMonth')}
          value={format(summaryData?.total_expenses ?? 0)}
          hint={countLabel(summaryData?.expense_count ?? 0, 'transaction')}
          icon={ArrowUpRight}
          tone="critical"
        />
        <StatCard
          label={t('dashboard.savingsThisMonth')}
          value={format(summaryData?.net_savings ?? 0)}
          hint={
            summaryData
              ? `${percentLabel(Number(summaryData.savings_rate.toFixed(1)))} of income kept`
              : 'No income recorded yet'
          }
          icon={PiggyBank}
          tone="neutral"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartContainer
          title={t('dashboard.incomeVsExpenses')}
          description="Last six months"
          isLoading={trends.isLoading}
          error={trends.error}
          isEmpty={(trends.data ?? []).every((row) => row.income === 0 && row.expenses === 0)}
          emptyTitle="No activity in the last six months"
          emptyDescription="Add an income or expense to see this chart."
          className="lg:col-span-2"
          height={280}
        >
          <IncomeExpenseChart data={trends.data ?? []} />
        </ChartContainer>

        <Card className="flex flex-col">
          <CardHeader
            title={t('dashboard.budgetUsage')}
            description={`${activeBudgets.length} active ${activeBudgets.length === 1 ? 'budget' : 'budgets'}`}
            action={
              <Link to="/budgets" className="text-xs font-medium text-brand hover:underline">
                Manage
              </Link>
            }
          />
          <CardContent className="flex flex-1 flex-col gap-4 pt-3">
            {budgets.isLoading ? (
              <div className="h-40 animate-pulse rounded-lg bg-line/60" />
            ) : activeBudgets.length === 0 ? (
              <EmptyState
                title="No active budgets"
                description="Create a monthly budget to track category spending."
                icon={PiggyBank}
                className="py-6"
                action={
                  <Link to="/budgets?new=1" className={buttonStyles({ size: 'sm', variant: 'outline' })}>
                    Create budget
                  </Link>
                }
              />
            ) : (
              <>
                <div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-ink">{format(budgetSpent)}</span>
                    <span className="text-xs text-ink-muted">of {format(budgetTotal)}</span>
                  </div>
                  <Progress
                    value={budgetUsage}
                    tone={budgetUsage > 100 ? 'critical' : budgetUsage > 80 ? 'caution' : 'brand'}
                    className="mt-2"
                    label="Monthly budget usage"
                  />
                  <p className="mt-1.5 text-xs text-ink-muted">
                    {budgetUsage > 100
                      ? `${percentLabel(budgetUsage - 100)} over your planned budget`
                      : `${percentLabel(100 - budgetUsage)} of planned budget left`}
                  </p>
                </div>

                <ul className="space-y-3">
                  {activeBudgets.slice(0, 3).map((budget) => {
                    const usage = usedPercent(budget.spent, budget.amount)
                    return (
                      <li key={budget.budget_id}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: budget.category_color ?? 'var(--brand)' }}
                              aria-hidden="true"
                            />
                            <span className="truncate text-ink">{budget.name}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-ink-muted">
                            {formatCompact(budget.spent)} / {formatCompact(budget.amount)}
                          </span>
                        </div>
                        <Progress
                          value={usage}
                          tone={budget.is_overspent ? 'critical' : usage > 80 ? 'caution' : 'brand'}
                          className="mt-1.5"
                          label={`${budget.name} usage`}
                        />
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartContainer
          title={t('dashboard.spendingByCategory')}
          description={formatMonth(month.start)}
          isLoading={breakdown.isLoading}
          error={breakdown.error}
          isEmpty={(breakdown.data ?? []).length === 0}
          emptyTitle="No expenses this month"
          emptyDescription="Expenses you record will be grouped by category here."
          height={230}
          growOnMobile
        >
          <CategoryDonut data={breakdown.data ?? []} />
        </ChartContainer>

        <Card className="flex flex-col">
          <CardHeader
            title={t('dashboard.accountBalances')}
            action={
              <Link to="/accounts" className="text-xs font-medium text-brand hover:underline">
                View all
              </Link>
            }
          />
          <CardContent className="flex-1 pt-2">
            {hasAccounts ? (
              <ul className="divide-y divide-line">
                {accountList.slice(0, 4).map((account) => (
                  <li key={account.account_id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="rounded-lg bg-canvas p-1.5 text-ink-muted">
                        <Wallet className="size-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{account.name}</p>
                        <p className="text-xs text-ink-subtle">{ACCOUNT_TYPE_LABELS[account.account_type]}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                      {format(account.current_balance)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No accounts yet"
                icon={Wallet}
                className="py-6"
                action={
                  <Link to="/accounts?new=1" className={buttonStyles({ size: 'sm' })}>
                    Add account
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader title={t('dashboard.thisMonth')} description={formatMonth(month.start)} />
          <CardContent className="flex-1 space-y-3 pt-3">
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted">Transactions</dt>
                <dd className="font-medium tabular-nums text-ink">{summaryData?.transaction_count ?? 0}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted">Income</dt>
                <dd className="font-medium tabular-nums text-positive">{format(summaryData?.total_income ?? 0)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted">Expenses</dt>
                <dd className="font-medium tabular-nums text-ink">{format(summaryData?.total_expenses ?? 0)}</dd>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-2">
                <dt className="text-ink-muted">Net savings</dt>
                <dd className="font-semibold tabular-nums text-ink">{format(summaryData?.net_savings ?? 0)}</dd>
              </div>
            </dl>

            <div className="rounded-lg bg-canvas p-3">
              <p className="text-xs font-medium text-ink">Quick actions</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Link
                  to="/transactions?new=1"
                  className={buttonStyles({ size: 'sm', variant: 'outline' })}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Transaction
                </Link>
                <Link to="/budgets?new=1" className={buttonStyles({ size: 'sm', variant: 'outline' })}>
                  Budget
                </Link>
                <Link to="/reports" className={buttonStyles({ size: 'sm', variant: 'outline' })}>
                  Export
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={t('dashboard.recentTransactions')}
          description="Your five most recent records"
          action={
            <Link to="/transactions" className="text-xs font-medium text-brand hover:underline">
              View all
            </Link>
          }
        />
        <CardContent className="pt-2">
          {recent.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-12 animate-pulse rounded-lg bg-line/50" />
              ))}
            </div>
          ) : recent.isError ? (
            <ErrorState error={recent.error} onRetry={() => void recent.refetch()} />
          ) : (recent.data ?? []).length === 0 ? (
            <EmptyState
              title="No transactions yet"
              description="Recorded income and expenses will appear here."
              icon={ArrowLeftRight}
              action={
                <Link to="/transactions?new=1" className={buttonStyles({ size: 'sm' })}>
                  Add transaction
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {(recent.data ?? []).map((transaction) => (
                <li key={transaction.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    {transaction.category ? (
                      <CategoryBadge
                        name={transaction.category.name}
                        color={transaction.category.color}
                        icon={transaction.category.icon}
                      />
                    ) : (
                      <Badge tone="brand">Transfer</Badge>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{transaction.title}</p>
                      <p className="truncate text-xs text-ink-subtle">
                        {formatDate(transaction.transaction_date)}
                        {transaction.account ? ` · ${transaction.account.name}` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={
                      transaction.type === 'income'
                        ? 'shrink-0 text-sm font-semibold tabular-nums text-positive'
                        : 'shrink-0 text-sm font-semibold tabular-nums text-ink'
                    }
                  >
                    {transaction.type === 'income' ? '+' : transaction.type === 'expense' ? '−' : ''}
                    {format(transaction.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

    </div>
  )
}
