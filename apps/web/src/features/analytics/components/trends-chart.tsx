import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { MonthlyTrendRow } from '@spendwise/shared'
import { useCurrency } from '@/hooks/use-currency'

export function TrendsChart({ data }: { data: MonthlyTrendRow[] }) {
  const { format, formatCompact } = useCurrency()
  const chartData = data.map((row) => ({
    label: row.month_label,
    income: row.income,
    expenses: row.expenses,
    net: row.net,
  }))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
        <defs>
          <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--brand)" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--caution)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--caution)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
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
          contentStyle={{
            backgroundColor: 'var(--elevated)',
            border: '1px solid var(--line)',
            borderRadius: 12,
            color: 'var(--ink)',
            fontSize: 12,
          }}
          labelStyle={{ color: 'var(--ink-muted)' }}
        />
        <Legend
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: 11, color: 'var(--ink-muted)' }}
        />
        <Area
          type="monotone"
          dataKey="income"
          name="Income"
          stroke="var(--brand)"
          strokeWidth={2}
          fill="url(#incomeFill)"
        />
        <Area
          type="monotone"
          dataKey="expenses"
          name="Expenses"
          stroke="var(--caution)"
          strokeWidth={2}
          fill="url(#expenseFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
