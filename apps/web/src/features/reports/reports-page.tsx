import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, Download, FileSpreadsheet } from 'lucide-react'
import type { TransactionType } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { DateRangePicker, type DateRange } from '@/components/common/date-range-picker'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { StatCard } from '@/components/common/stat-card'
import { PageHeader } from '@/components/layout/page-header'
import { useCategoryBreakdown, useFinancialSummary, useMonthlyTrends } from '@/features/analytics/hooks'
import { useCurrency } from '@/hooks/use-currency'
import { useI18n } from '@/i18n'
import { currentMonthBounds, formatMonth, formatRangeLabel } from '@/lib/dates'
import { percentLabel } from '@/lib/money'
import { describeError } from '@/lib/errors'
import { downloadCsv, isExportFunctionConfigured, requestExport } from '@/services/reports'

const EXPORT_TYPES: {
  value: 'all' | TransactionType
  labelKey: 'reports.allTransactions' | 'reports.incomeOnly' | 'reports.expensesOnly' | 'reports.transfersOnly'
}[] = [
  { value: 'all', labelKey: 'reports.allTransactions' },
  { value: 'income', labelKey: 'reports.incomeOnly' },
  { value: 'expense', labelKey: 'reports.expensesOnly' },
  { value: 'transfer', labelKey: 'reports.transfersOnly' },
]

function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function ReportsPage() {
  const [range, setRange] = useState<DateRange>(currentMonthBounds)
  const [exportType, setExportType] = useState<'all' | TransactionType>('all')
  const [isExporting, setIsExporting] = useState(false)
  const [exportNotice, setExportNotice] = useState<string | null>(null)
  const [exportSource, setExportSource] = useState<'edge-function' | 'client' | null>(null)

  const { format } = useCurrency()
  const { t } = useI18n()
  const summary = useFinancialSummary(range.start, range.end)
  const expenseBreakdown = useCategoryBreakdown(range.start, range.end, 'expense')
  const incomeBreakdown = useCategoryBreakdown(range.start, range.end, 'income')
  const trends = useMonthlyTrends(12)

  const monthlyRows = useMemo(() => {
    const rows = trends.data ?? []
    return rows.filter((row) => row.month_start >= `${range.start.slice(0, 7)}-01` && row.month_start <= range.end)
  }, [trends.data, range])

  const handleExport = async () => {
    setIsExporting(true)
    setExportNotice(null)
    try {
      const result = await requestExport(
        {
          start: range.start,
          end: range.end,
          ...(exportType === 'all' ? {} : { type: exportType }),
        },
        format(0).replace(/[\d.,\s]/g, '') || 'PKR',
      )
      downloadCsv(result.csv, result.filename)
      setExportSource(result.source)
      toast.success(result.source === 'edge-function' ? 'Export ready' : 'CSV downloaded')
      if (result.notice) setExportNotice(result.notice)
    } catch (error) {
      toast.error(describeError(error, 'Could not create the export.'))
    } finally {
      setIsExporting(false)
    }
  }

  const summaryData = summary.data

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('reports.title')}
        description={t('reports.description')}
        actions={
          <Button leftIcon={<Download className="size-4" />} onClick={handleExport} isLoading={isExporting}>
            {t('reports.exportCsv')}
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-end">
          <DateRangePicker range={range} onChange={setRange} idPrefix="reports-range" />
          <div>
            <label htmlFor="export-type" className="mb-1 block text-xs font-medium text-ink-muted">
              {t('reports.rowsToInclude')}
            </label>
            <Select
              id="export-type"
              value={exportType}
              onChange={(event) => setExportType(event.target.value as 'all' | TransactionType)}
              className="h-9"
            >
              {EXPORT_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <p className="mt-2 text-xs text-ink-subtle">
          {t('analytics.reportingOn', { range: formatRangeLabel(range.start, range.end) })}
        </p>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink-muted">
          <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
          <p>
            Exports are requested from the <code className="font-medium text-ink">export-report</code> Edge
            Function first. That function is not deployed in this project yet, so the CSV is generated in
            your browser from your own records under row-level security. Deploy it with{' '}
            <code className="font-medium text-ink">npm run functions:deploy</code> to switch to
            server-side streaming.
            {exportSource === 'client' ? ' This export was generated in the browser.' : null}
            {exportSource === 'edge-function' ? ' This export came from the Edge Function.' : null}
          </p>
        </div>

        {exportNotice ? (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-caution/30 bg-caution-soft px-3 py-2 text-xs text-caution" role="status">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{exportNotice}</p>
          </div>
        ) : null}

        {!isExportFunctionConfigured() ? (
          <p className="mt-2 text-xs text-critical">
            KharchFlow is not configured, so exports cannot be generated.
          </p>
        ) : null}
      </Card>

      {summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label={t('reports.totalIncome')}
            value={format(summaryData?.total_income ?? 0)}
            hint={countLabel(summaryData?.income_count ?? 0, 'income entry', 'income entries')}
            isLoading={summary.isLoading}
          />
          <StatCard
            label={t('reports.totalExpenses')}
            value={format(summaryData?.total_expenses ?? 0)}
            hint={countLabel(summaryData?.expense_count ?? 0, 'expense entry', 'expense entries')}
            isLoading={summary.isLoading}
            tone="critical"
          />
          <StatCard
            label={t('reports.netSavings')}
            value={format(summaryData?.net_savings ?? 0)}
            hint={countLabel(summaryData?.transaction_count ?? 0, 'transaction')}
            isLoading={summary.isLoading}
            tone="positive"
          />
          <StatCard
            label="Savings rate"
            value={percentLabel(Number((summaryData?.savings_rate ?? 0).toFixed(1)))}
            hint="Income kept in this range"
            isLoading={summary.isLoading}
            tone="neutral"
          />
        </div>
      )}

      <p className="text-xs text-ink-subtle">
        Income and expense totals cover recorded transactions only. Account opening balances are
        reported separately on the dashboard, are never counted as income, and are added to the CSV
        as their own section so they are never counted as a transaction.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryReportCard
          title="Expense report"
          description="Where money went, by category"
          rows={expenseBreakdown.data ?? []}
          isLoading={expenseBreakdown.isLoading}
          error={expenseBreakdown.error}
          onRetry={() => void expenseBreakdown.refetch()}
          tone="critical"
        />
        <CategoryReportCard
          title={t('reports.incomeOnly')}
          description="Where money came from, by category"
          rows={incomeBreakdown.data ?? []}
          isLoading={incomeBreakdown.isLoading}
          error={incomeBreakdown.error}
          onRetry={() => void incomeBreakdown.refetch()}
          tone="positive"
        />
      </div>

      <Card>
        <CardHeader title={t('reports.monthlyReport')} description="Last twelve months of income, expenses and net" />
        <CardContent className="pt-2">
          {trends.isLoading ? (
            <div className="h-32 animate-pulse rounded-lg bg-line/50" />
          ) : trends.isError ? (
            <ErrorState error={trends.error} onRetry={() => void trends.refetch()} />
          ) : monthlyRows.length === 0 ? (
            <EmptyState title="No months in this range" className="py-8" />
          ) : (
            <>
              {/* Phones: one card per month, so no four-column money table is squeezed. */}
              <ul className="divide-y divide-line sm:hidden">
                {monthlyRows.map((row) => (
                  <li key={row.month_start} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{formatMonth(row.month_start)}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        <span className="text-positive">+{format(row.income)}</span>
                        {' · '}
                        <span>−{format(row.expenses)}</span>
                      </p>
                    </div>
                    <p
                      className={
                        row.net >= 0
                          ? 'shrink-0 text-sm font-semibold tabular-nums text-ink'
                          : 'shrink-0 text-sm font-semibold tabular-nums text-critical'
                      }
                    >
                      {format(row.net)}
                    </p>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Monthly income, expenses and net savings</caption>
                <thead>
                  <tr className="border-b border-line text-start text-xs uppercase tracking-wide text-ink-subtle">
                    <th scope="col" className="py-2 pe-3 font-medium">Month</th>
                    <th scope="col" className="py-2 pe-3 text-end font-medium">Income</th>
                    <th scope="col" className="py-2 pe-3 text-end font-medium">Expenses</th>
                    <th scope="col" className="py-2 text-end font-medium">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyRows.map((row) => (
                    <tr key={row.month_start} className="border-b border-line/60 last:border-0">
                      <td className="py-2 pe-3 text-ink">{formatMonth(row.month_start)}</td>
                      <td className="py-2 pe-3 text-end tabular-nums text-positive">{format(row.income)}</td>
                      <td className="py-2 pe-3 text-end tabular-nums text-ink-muted">{format(row.expenses)}</td>
                      <td
                        className={
                          row.net >= 0
                            ? 'py-2 text-end font-medium tabular-nums text-ink'
                            : 'py-2 text-end font-medium tabular-nums text-critical'
                        }
                      >
                        {format(row.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

interface CategoryReportCardProps {
  title: string
  description: string
  rows: { category_id: string | null; category_name: string; category_color: string; total: number; share_percentage: number; transaction_count: number }[]
  isLoading: boolean
  error: unknown
  onRetry: () => void
  tone: 'critical' | 'positive'
}

function CategoryReportCard({ title, description, rows, isLoading, error, onRetry, tone }: CategoryReportCardProps) {
  const { format } = useCurrency()

  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardContent className="pt-2">
        {isLoading ? (
          <div className="h-32 animate-pulse rounded-lg bg-line/50" />
        ) : error ? (
          <ErrorState error={error} onRetry={onRetry} />
        ) : rows.length === 0 ? (
          <EmptyState title="Nothing in this range" className="py-8" />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={`${row.category_id ?? 'none'}-${row.category_name}`} className="flex items-center justify-between gap-2 py-2.5">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: row.category_color }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-sm text-ink">{row.category_name}</span>
                  <Badge tone="neutral">{row.transaction_count}</Badge>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-ink-subtle">{Math.round(row.share_percentage)}%</span>
                  <span
                    className={
                      tone === 'positive'
                        ? 'text-sm font-semibold tabular-nums text-positive'
                        : 'text-sm font-semibold tabular-nums text-ink'
                    }
                  >
                    {format(row.total)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
