import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { CategoryBadge } from '@/components/common/category-badge'

const months = [
  { label: 'Jul', income: 62, expense: 38 },
  { label: 'Aug', income: 74, expense: 46 },
  { label: 'Sep', income: 58, expense: 51 },
  { label: 'Oct', income: 82, expense: 44 },
  { label: 'Nov', income: 70, expense: 39 },
]

const categories = [
  { name: 'Food', color: '#F97316', icon: 'utensils' },
  { name: 'Transportation', color: '#3B82F6', icon: 'car' },
  { name: 'Bills', color: '#8B5CF6', icon: 'receipt' },
]

const recent = [
  { title: 'Grocery run', category: categories[0]!, amount: '-4,250.00', when: 'Today' },
  { title: 'Monthly salary', category: { name: 'Salary', color: '#22C55E', icon: 'briefcase' }, amount: '+185,000.00', when: 'Nov 1' },
  { title: 'Fuel top-up', category: categories[1]!, amount: '-6,100.00', when: 'Oct 30' },
]

/**
 * A designed preview of the dashboard. The numbers are sample content and are
 * labelled as such — the landing page never queries a stranger's data.
 */
export function LandingPreview() {
  return (
    <div className="relative">
      <div
        className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-200/50 via-brand-100/20 to-transparent blur-xl dark:from-brand-500/15"
        aria-hidden="true"
      />

      <Card className="overflow-hidden border-line/80 shadow-pop">
        <div className="flex items-center justify-between border-b border-line bg-canvas/60 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand text-brand-ink">
              <Wallet className="size-3.5" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold text-ink">Dashboard</span>
          </div>
          <Badge tone="neutral">Sample data preview</Badge>
        </div>

        <div className="space-y-3.5 p-4">
          <div className="rounded-xl border border-line bg-canvas/50 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">Total balance</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">Rs 245,300.00</p>
            <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1 text-positive">
                <ArrowDownLeft className="size-3" aria-hidden="true" />
                Income Rs 185,000
              </span>
              <span className="inline-flex items-center gap-1 text-critical">
                <ArrowUpRight className="size-3" aria-hidden="true" />
                Expenses Rs 62,450
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-line p-3.5">
            <div className="flex items-baseline justify-between">
              <p className="text-xs font-medium text-ink">Income vs expenses</p>
              <div className="flex items-center gap-2 text-[10px] text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-full bg-brand" aria-hidden="true" />
                  Income
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-full bg-brand-200" aria-hidden="true" />
                  Expenses
                </span>
              </div>
            </div>
            <div className="mt-3 flex h-24 items-end gap-2" aria-hidden="true">
              {months.map((month) => (
                <div key={month.label} className="flex flex-1 items-end gap-1">
                  <div className="flex-1 rounded-t-sm bg-brand" style={{ height: `${month.income}%` }} />
                  <div className="flex-1 rounded-t-sm bg-brand-200" style={{ height: `${month.expense}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex gap-2 text-[10px] text-ink-subtle" aria-hidden="true">
              {months.map((month) => (
                <span key={month.label} className="flex-1 text-center">
                  {month.label}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-line p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-ink">Food budget</p>
              <span className="text-[11px] text-ink-muted">Rs 8,000 of 20,000</span>
            </div>
            <Progress value={40} tone="brand" className="mt-2.5" label="Food budget used" />
          </div>

          <ul className="space-y-2">
            {recent.map((item) => (
              <li key={item.title} className="flex items-center justify-between gap-2 rounded-lg px-1 py-1">
                <div className="flex min-w-0 items-center gap-2">
                  <CategoryBadge
                    name={item.category.name}
                    color={item.category.color}
                    icon={item.category.icon}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">{item.title}</p>
                    <p className="text-[10px] text-ink-subtle">{item.when}</p>
                  </div>
                </div>
                <span
                  className={
                    item.amount.startsWith('+')
                      ? 'shrink-0 text-xs font-semibold tabular-nums text-positive'
                      : 'shrink-0 text-xs font-semibold tabular-nums text-ink'
                  }
                >
                  {item.amount}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  )
}
