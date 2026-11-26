import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { CategoryBreakdownRow } from '@spendwise/shared'
import { useCurrency } from '@/hooks/use-currency'

const FALLBACK_COLORS = ['#059669', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6']

export function CategoryDonut({ data }: { data: CategoryBreakdownRow[] }) {
  const { format } = useCurrency()
  const chartData = data.map((row, index) => ({
    name: row.category_name,
    value: row.total,
    share: row.share_percentage,
    color: row.category_color || FALLBACK_COLORS[index % FALLBACK_COLORS.length]!,
  }))

  const header = (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
      <span className="text-[11px] uppercase tracking-wide text-ink-subtle">Total spend</span>
      <span className="text-lg font-semibold tabular-nums text-ink">
        {format(chartData.reduce((sum, row) => sum + row.value, 0))}
      </span>
    </div>
  )

  return (
    <div className="flex h-full flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative mx-auto h-full min-h-40 w-full max-w-[240px] flex-1">
        {header}
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="var(--surface)"
              strokeWidth={2}
            >
              {chartData.map((row) => (
                <Cell key={row.name} fill={row.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [format(Number(value)), String(name)]}
              contentStyle={{
                backgroundColor: 'var(--elevated)',
                border: '1px solid var(--line)',
                borderRadius: 12,
                color: 'var(--ink)',
                fontSize: 12,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className="space-y-2 sm:max-w-[45%] sm:flex-1">
        {chartData.slice(0, 5).map((row) => (
          <li key={row.name} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
                aria-hidden="true"
              />
              <span className="truncate text-ink">{row.name}</span>
            </span>
            <span className="shrink-0 tabular-nums text-ink-muted">{Math.round(row.share)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
