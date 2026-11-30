/**
 * Shared chart tooltip.
 *
 * Recharts' default tooltip paints each value in the series colour, which makes
 * dark slice colours unreadable on a dark surface. This renders the tooltip with
 * theme tokens instead: the colour is a dot, the label uses `ink-muted` and the
 * value uses `ink`, so it stays legible in every light and dark palette.
 */

export interface ChartTooltipEntry {
  name?: string | number
  value?: string | number
  color?: string
  payload?: { color?: string; fill?: string; name?: string }
}

export interface ChartTooltipProps {
  active?: boolean
  payload?: ChartTooltipEntry[]
  label?: string | number
  valueFormatter?: (value: number) => string
  /** Omit the header row (pie charts carry the name on each row instead). */
  showLabel?: boolean
}

export function ChartTooltip({
  active,
  payload,
  label,
  valueFormatter,
  showLabel = true,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null

  const heading = showLabel && label !== undefined && label !== '' ? String(label) : null

  return (
    <div className="max-w-[220px] rounded-xl border border-line bg-elevated px-3 py-2 text-xs shadow-pop">
      {heading ? <p className="mb-1.5 font-medium text-ink">{heading}</p> : null}
      <ul className="space-y-1">
        {payload.map((entry, index) => {
          const numeric = Number(entry.value)
          const value = Number.isFinite(numeric)
            ? valueFormatter
              ? valueFormatter(numeric)
              : String(numeric)
            : String(entry.value ?? '')
          const dot = entry.payload?.color ?? entry.payload?.fill ?? entry.color ?? 'var(--brand)'
          return (
            <li key={`${String(entry.name ?? index)}-${index}`} className="flex items-center gap-2">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: dot }}
                aria-hidden="true"
              />
              <span className="min-w-0 truncate text-ink-muted">{entry.name ?? ''}</span>
              <span className="ml-auto shrink-0 font-semibold tabular-nums text-ink">{value}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
