import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { CategoryBreakdownRow } from '@spendwise/shared'
import { ChartTooltip } from '@/components/charts/chart-tooltip'
import { useCurrency } from '@/hooks/use-currency'

const FALLBACK_COLORS = ['#059669', '#0ea5e9', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6']

export function CategoryDonut({ data }: { data: CategoryBreakdownRow[] }) {
  const { format, formatCompact } = useCurrency()
  const chartData = data.map((row, index) => ({
    name: row.category_name,
    value: row.total,
    share: row.share_percentage,
    color: row.category_color || FALLBACK_COLORS[index % FALLBACK_COLORS.length]!,
  }))

  const total = chartData.reduce((sum, row) => sum + row.value, 0)

  // The centre must stay inside the donut hole on narrow cards, so phones get
  // the compact amount and desktop keeps the full value.
  const header = (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
      <span className="text-[10px] uppercase tracking-wide text-ink-subtle sm:text-[11px]">
        Total spend
      </span>
      <span
        className="mt-0.5 block max-w-full truncate text-sm font-semibold tabular-nums text-ink sm:text-lg"
        title={format(total)}
      >
        <span className="sm:hidden">{formatCompact(total)}</span>
        <span className="hidden sm:inline">{format(total)}</span>
      </span>
    </div>
  )

  return (
    <div className="flex h-full flex-col gap-3 sm:flex-row sm:items-center">
      {/*
        A percentage height inside a `h-auto` parent resolves to `auto`, and
        Recharts renders nothing for a zero-height container — so the phone
        gets a definite height here while the card keeps growing around it.
      */}
      <div className="relative mx-auto h-[200px] w-full max-w-[240px] flex-none sm:h-full sm:flex-1">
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
              cursor={false}
              content={<ChartTooltip showLabel={false} valueFormatter={format} />}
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
