import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, PiggyBank, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { buttonStyles } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { ChartContainer } from '@/components/charts/chart-container'
import { DateRangePicker, type DateRange } from '@/components/common/date-range-picker'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageLoading } from '@/components/common/loading-state'
import { StatCard } from '@/components/common/stat-card'
import { SelectMenu } from '@/components/ui/select-menu'
import { PageHeader } from '@/components/layout/page-header'
import { useI18n } from '@/i18n'
import { useAccountBalances } from '@/features/accounts/hooks'
import { useCurrency } from '@/hooks/use-currency'
import { addMonths, currentMonthBounds, formatRangeLabel } from '@/lib/dates'
import { percentLabel, sumMoney, usedPercent } from '@/lib/money'
import {
  useBudgetUtilization,
  useCategoryBreakdown,
  useFinancialSummary,
  useMonthlyTrends,
  useTopCategories,
  useTotalBalance,
} from './hooks'
import { TopCategoriesChart } from './components/top-categories-chart'
import { TrendsChart } from './components/trends-chart'

function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

function initialRange(): DateRange {
  const current = currentMonthBounds()
  return { start: addMonths(current.start, -2), end: current.end }
}

export function AnalyticsPage() {
  const [range, setRange] = useState<DateRange>(initialRange)
  const [breakdownType, setBreakdownType] = useState<'expense' | 'income'>('expense')
  const [trendMonths, setTrendMonths] = useState(6)

  const { format } = useCurrency()
  const { t } = useI18n()
  const summary = useFinancialSummary(range.start, range.end)
  const balance = useTotalBalance()
  const trends = useMonthlyTrends(trendMonths)
  const breakdown = useCategoryBreakdown(range.start, range.end, breakdownType)
  const topCategories = useTopCategories(range.start, range.end, 6)
  const utilization = useBudgetUtilization(range.end)
  const accounts = useAccountBalances()

  const isLoading = summary.isLoading || balance.isLoading || trends.isLoading

  const accountRows = accounts.data ?? []
  const accountsTotal = useMemo(
    () => sumMoney(accountRows.map((account) => account.current_balance)),
    [accountRows],
  )

  if (isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title={t('analytics.title')} />
        <PageLoading cards={4} rows={3} />
      </div>
    )
  }

  const summaryData = summary.data

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('analytics.title')}
        description={t('analytics.description')}
        actions={
          <Link to="/reports" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
            {t('nav.reports')}
          </Link>
        }
      />

      {/*
        All three filters share one grid row and top alignment. The dropdowns
        previously used `items-end` inside a shorter column, so they were pushed
        below the date inputs' baseline and their menus opened past the card.
        `SelectMenu` also anchors its popover to the trigger width instead of the
        column, which keeps it inside the card at every width.
      */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
          <DateRangePicker
            range={range}
            onChange={setRange}
            idPrefix="analytics-range"
            className="sm:col-span-2 xl:col-span-1"
          />
          <SelectMenu
            id="breakdown-type"
            label={t('analytics.breakdown')}
            value={breakdownType}
            onChange={setBreakdownType}
            options={[
              { value: 'expense', label: t('analytics.expenses') },
              { value: 'income', label: t('analytics.income') },
            ]}
          />
          <SelectMenu
            id="trend-months"
            label={t('analytics.trendWindow')}
            value={String(trendMonths)}
            onChange={(value) => setTrendMonths(Number(value))}
            options={[
              { value: '6', label: t('analytics.months6') },
              { value: '12', label: t('analytics.months12') },
            ]}
          />
        </div>
        <p className="mt-2 text-xs text-ink-subtle">
          {t('analytics.reportingOn', { range: formatRangeLabel(range.start, range.end) })}
        </p>
      </Card>

      {summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label={t('analytics.income')}
            value={format(summaryData?.total_income ?? 0)}
            hint={countLabel(summaryData?.income_count ?? 0, 'entry', 'entries')}
            icon={ArrowDownLeft}
            tone="positive"
          />
          <StatCard
            label={t('analytics.expenses')}
            value={format(summaryData?.total_expenses ?? 0)}
            hint={countLabel(summaryData?.expense_count ?? 0, 'entry', 'entries')}
            icon={ArrowUpRight}
            tone="critical"
          />
          <StatCard
            label="Net savings"
            value={format(summaryData?.net_savings ?? 0)}
            hint={`${countLabel(summaryData?.transaction_count ?? 0, 'transaction')} in range`}
            icon={PiggyBank}
            tone="brand"
          />
          <StatCard
            label="Savings rate"
            value={percentLabel(Number((summaryData?.savings_rate ?? 0).toFixed(1)))}
            hint="Share of income kept"
            icon={Wallet}
            tone="neutral"
          />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartContainer
          title={t('analytics.incomeAndExpenses')}
          description={`Last ${trendMonths} months`}
          isLoading={trends.isLoading}
          error={trends.error}
          isEmpty={(trends.data ?? []).every((row) => row.income === 0 && row.expenses === 0)}
          emptyTitle="No activity yet"
          emptyDescription="Record income or expenses to populate the trend."
          className="lg:col-span-2"
          height={300}
        >
          <TrendsChart data={trends.data ?? []} />
        </ChartContainer>

        <ChartContainer
          title={breakdownType === 'expense' ? t('analytics.spendingByCategory') : t('analytics.income')}
          description="For the selected range"
          isLoading={breakdown.isLoading}
          error={breakdown.error}
          isEmpty={(breakdown.data ?? []).length === 0}
          emptyTitle="Nothing in this range"
          emptyDescription="Try a wider date range."
          height={300}
        >
          <ul className="flex h-full flex-col justify-center gap-2.5 overflow-y-auto pe-1 scrollbar-slim">
            {(breakdown.data ?? []).map((row) => (
              <li key={`${row.category_id ?? 'none'}-${row.category_name}`}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: row.category_color }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-ink">{row.category_name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-muted">{format(row.total)}</span>
                </div>
                <Progress
                  value={row.share_percentage}
                  className="mt-1"
                  tone={breakdownType === 'expense' ? 'brand' : 'positive'}
                  label={`${row.category_name} share`}
                />
              </li>
            ))}
          </ul>
        </ChartContainer>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartContainer
          title={t('analytics.topCategories')}
          description="Largest expenses in the selected range"
          isLoading={topCategories.isLoading}
          error={topCategories.error}
          isEmpty={(topCategories.data ?? []).length === 0}
          emptyTitle="No spending in this range"
          height={260}
        >
          <TopCategoriesChart data={topCategories.data ?? []} />
        </ChartContainer>

        <Card className="flex flex-col">
          <CardHeader
            title={t('analytics.accountOverview')}
            description="Current balances from the balances view"
            action={
              <Link to="/accounts" className="text-xs font-medium text-brand hover:underline">
                Manage
              </Link>
            }
          />
          <CardContent className="flex-1 space-y-3 pt-3">
            {accountRows.length === 0 ? (
              <EmptyState title="No accounts yet" icon={Wallet} className="py-8" />
            ) : (
              <>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-ink-muted">Combined</span>
                  <span className="text-sm font-semibold tabular-nums text-ink">{format(accountsTotal)}</span>
                </div>
                <ul className="space-y-2.5">
                  {accountRows.map((account) => {
                    const share = accountsTotal > 0 ? (account.current_balance / accountsTotal) * 100 : 0
                    return (
                      <li key={account.account_id}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate text-ink">{account.name}</span>
                          <span className="shrink-0 tabular-nums text-ink-muted">
                            {format(account.current_balance)}
                          </span>
                        </div>
                        <Progress
                          value={Math.max(0, Math.min(100, share))}
                          className="mt-1"
                          label={`${account.name} share of balance`}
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

      <Card>
        <CardHeader
          title={t('analytics.budgetUtilization')}
          description="Budgets covering the end of the selected range"
          action={
            <Link to="/budgets" className="text-xs font-medium text-brand hover:underline">
              Budgets
            </Link>
          }
        />
        <CardContent className="pt-2">
          {utilization.isLoading ? (
            <div className="h-24 animate-pulse rounded-lg bg-line/50" />
          ) : utilization.isError ? (
            <ErrorState error={utilization.error} onRetry={() => void utilization.refetch()} />
          ) : (utilization.data ?? []).length === 0 ? (
            <EmptyState title="No budgets in this range" description="Create a budget to track usage." className="py-8" />
          ) : (
            <ul className="divide-y divide-line">
              {(utilization.data ?? []).map((budget) => {
                const usage = usedPercent(budget.spent, budget.amount)
                return (
                  <li key={budget.budget_id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{budget.name}</span>
                        {budget.category_name ? (
                          <Badge tone="neutral">{budget.category_name}</Badge>
                        ) : (
                          <Badge tone="brand">All spending</Badge>
                        )}
                        {budget.is_overspent ? <Badge tone="critical">Over budget</Badge> : null}
                      </div>
                      <span className="text-xs tabular-nums text-ink-muted">
                        {format(budget.spent)} / {format(budget.amount)} · {percentLabel(usage)}
                      </span>
                    </div>
                    <Progress
                      value={usage}
                      tone={budget.is_overspent ? 'critical' : usage > 80 ? 'caution' : 'brand'}
                      className="mt-2"
                      label={`${budget.name} utilization`}
                    />
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
