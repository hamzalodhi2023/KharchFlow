import { useId } from 'react'
import { addMonths, currentMonthBounds, monthBounds, todayIso } from '@/lib/dates'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/cn'

export interface DateRange {
  start: string
  end: string
}

interface DateRangePickerProps {
  range: DateRange
  onChange: (range: DateRange) => void
  showPresets?: boolean
  className?: string
  idPrefix?: string
}

function presets(): { label: string; range: DateRange }[] {
  const current = currentMonthBounds()
  const previousMonthStart = addMonths(current.start, -1)
  const previous = monthBounds(previousMonthStart)
  const quarterStart = addMonths(current.start, -2)
  return [
    { label: 'This month', range: current },
    { label: 'Last month', range: previous },
    { label: 'Last 3 months', range: { start: quarterStart, end: current.end } },
    { label: 'This year', range: { start: `${todayIso().slice(0, 4)}-01-01`, end: `${todayIso().slice(0, 4)}-12-31` } },
  ]
}

export function DateRangePicker({
  range,
  onChange,
  showPresets = true,
  className,
  idPrefix,
}: DateRangePickerProps) {
  const generated = useId()
  const prefix = idPrefix ?? generated

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={`${prefix}-start`} className="mb-1 block text-xs font-medium text-ink-muted">
            From
          </label>
          <Input
            id={`${prefix}-start`}
            type="date"
            value={range.start}
            max={range.end || undefined}
            onChange={(event) => onChange({ ...range, start: event.target.value })}
            className="h-9"
          />
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor={`${prefix}-end`} className="mb-1 block text-xs font-medium text-ink-muted">
            To
          </label>
          <Input
            id={`${prefix}-end`}
            type="date"
            value={range.end}
            min={range.start || undefined}
            onChange={(event) => onChange({ ...range, end: event.target.value })}
            className="h-9"
          />
        </div>
      </div>

      {showPresets ? (
        <div className="flex flex-wrap gap-1.5">
          {presets().map((preset) => {
            const active = preset.range.start === range.start && preset.range.end === range.end
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChange(preset.range)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-brand/30 bg-brand-soft text-brand'
                    : 'border-line text-ink-muted hover:border-line-strong hover:text-ink',
                )}
                aria-pressed={active}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
