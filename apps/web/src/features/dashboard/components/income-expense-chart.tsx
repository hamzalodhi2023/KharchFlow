import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { MonthlyTrendRow } from '@spendwise/shared'
import { useCurrency } from '@/hooks/use-currency'

export function IncomeExpenseChart({ data }: { data: MonthlyTrendRow[] }) {
  const { format, formatCompact } = useCurrency()
  const chartData = data.map((row) => ({
    label: row.month_label,
    income: row.income,
    expenses: row.expenses,
  }))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barGap={4}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--ink-subtle)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: 'var(--ink-subtle)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(value: number) => formatCompact(value)}
          width={64}
        />
        <Tooltip
          formatter={(value) => format(Number(value))}
          cursor={{ fill: 'var(--line)', opacity: 0.35 }}
          contentStyle={{
            backgroundColor: 'var(--elevated)',
            border: '1px solid var(--line)',
            borderRadius: 12,
            color: 'var(--ink)',
            fontSize: 12,
          }}
          labelStyle={{ color: 'var(--ink-muted)' }}
        />
        <Bar dataKey="income" name="Income" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Bar dataKey="expenses" name="Expenses" fill="var(--brand-soft)" radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  )
}
