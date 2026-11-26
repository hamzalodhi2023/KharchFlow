/**
 * Calendar-date helpers.
 *
 * Financial dates are plain `YYYY-MM-DD` strings from Postgres `DATE` columns.
 * They are parsed as local calendar dates (never UTC midnight) so a user west of
 * Greenwich does not see a transaction jump to the previous day.
 */

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function todayIso(): string {
  return toIsoDate(new Date())
}

export function parseIsoDate(value: string): Date | null {
  if (!ISO_DATE.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  const parsed = new Date(year, month - 1, day)
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) {
    return null
  }
  return parsed
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null
}

export function monthBounds(dateIso: string): { start: string; end: string } {
  const parsed = parseIsoDate(dateIso) ?? new Date()
  const start = new Date(parsed.getFullYear(), parsed.getMonth(), 1)
  const end = new Date(parsed.getFullYear(), parsed.getMonth() + 1, 0)
  return { start: toIsoDate(start), end: toIsoDate(end) }
}

export function currentMonthBounds(): { start: string; end: string } {
  return monthBounds(todayIso())
}

export function addMonths(dateIso: string, months: number): string {
  const parsed = parseIsoDate(dateIso)
  if (!parsed) return dateIso
  const target = new Date(parsed.getFullYear(), parsed.getMonth() + months, 1)
  return toIsoDate(target)
}

export function startOfMonth(dateIso: string): string {
  return monthBounds(dateIso).start
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const shortDateFormatter = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' })

const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' })

export function formatDate(dateIso: string): string {
  const parsed = parseIsoDate(dateIso)
  return parsed ? dateFormatter.format(parsed) : dateIso
}

export function formatShortDate(dateIso: string): string {
  const parsed = parseIsoDate(dateIso)
  return parsed ? shortDateFormatter.format(parsed) : dateIso
}

export function formatMonth(dateIso: string): string {
  const parsed = parseIsoDate(dateIso)
  return parsed ? monthFormatter.format(parsed) : dateIso
}

export function formatRangeLabel(start: string, end: string): string {
  const startDate = parseIsoDate(start)
  const endDate = parseIsoDate(end)
  if (!startDate || !endDate) return `${start} – ${end}`
  const sameYear = startDate.getFullYear() === endDate.getFullYear()
  const formatter = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
  return `${formatter.format(startDate)} – ${dateFormatter.format(endDate)}`
}

/** Inclusive day count between two ISO dates. */
export function daysBetween(start: string, end: string): number {
  const from = parseIsoDate(start)
  const to = parseIsoDate(end)
  if (!from || !to) return 0
  return Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1
}

/** Months covered by a range, used for average-per-month figures. */
export function monthsCovered(start: string, end: string): number {
  const from = parseIsoDate(start)
  const to = parseIsoDate(end)
  if (!from || !to) return 1
  const months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + 1
  return Math.max(months, 1)
}

/** Last N months as `{ start, end }` ranges, oldest first, ending this month. */
export function lastMonths(count: number): { start: string; end: string; label: string }[] {
  const bounds = currentMonthBounds()
  const result: { start: string; end: string; label: string }[] = []
  for (let index = count - 1; index >= 0; index -= 1) {
    const start = addMonths(bounds.start, -index)
    const monthBoundsValue = monthBounds(start)
    result.push({ ...monthBoundsValue, label: formatMonth(start) })
  }
  return result
}

export function monthLabelFromDate(dateIso: string): string {
  return formatMonth(`${dateIso.slice(0, 7)}-01`)
}
