import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { CategoryBreakdownRow } from '@spendwise/shared'
import { useCurrency } from '@/hooks/use-currency'

export function TopCategoriesChart({ data }: { data: CategoryBreakdownRow[] }) {
  const { format, formatCompact } = useCurrency()
  const chartData = data.map((row) => ({
    name: row.category_name,
    total: row.total,
    color: row.category_color,
  }))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={chartData}
        layout="vertical"
        margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
      >
        <XAxis
          type="number"
          tick={{ fill: 'var(--ink-subtle)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(value: number) => formatCompact(value)}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={104}
          tick={{ fill: 'var(--ink-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          formatter={(value) => [format(Number(value)), 'Spent']}
          cursor={{ fill: 'var(--line)', opacity: 0.3 }}
          contentStyle={{
            backgroundColor: 'var(--elevated)',
            border: '1px solid var(--line)',
            borderRadius: 12,
            color: 'var(--ink)',
            fontSize: 12,
          }}
        />
        <Bar dataKey="total" radius={[0, 6, 6, 0]} maxBarSize={22}>
          {chartData.map((row) => (
            <Cell key={row.name} fill={row.color || 'var(--brand)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
