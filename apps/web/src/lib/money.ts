/**
 * Decimal-safe money helpers.
 *
 * Postgres stores money as NUMERIC(14,2), and the Data API returns it as a JSON
 * number. Values are converted to integer minor units before any arithmetic so
 * adding amounts never accumulates binary floating-point error.
 */

export function toMinorUnits(value: number): number {
  return Math.round(value * 100)
}

export function fromMinorUnits(minor: number): number {
  return minor / 100
}

export function sumMoney(values: readonly (number | null | undefined)[]): number {
  let minor = 0
  for (const value of values) {
    if (value === null || value === undefined || Number.isNaN(value)) continue
    minor += toMinorUnits(value)
  }
  return fromMinorUnits(minor)
}

export function addMoney(...values: number[]): number {
  return sumMoney(values)
}

export function subtractMoney(left: number, right: number): number {
  return fromMinorUnits(toMinorUnits(left) - toMinorUnits(right))
}

/** A budget's percentage used, rounded to 1 decimal place. */
export function usedPercent(spent: number, total: number): number {
  if (toMinorUnits(total) <= 0) return 0
  return Math.round((spent / total) * 1000) / 10
}

const formatterCache = new Map<string, Intl.NumberFormat>()

function formatterFor(currency: string, compact: boolean): Intl.NumberFormat {
  const cacheKey = `${currency}:${compact ? 'compact' : 'plain'}`
  const cached = formatterCache.get(cacheKey)
  if (cached) return cached

  let formatter: Intl.NumberFormat
  try {
    formatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: compact ? 0 : 2,
      maximumFractionDigits: compact ? 1 : 2,
      notation: compact ? 'compact' : 'standard',
    })
  } catch {
    // An unexpected currency code must never crash a money screen.
    formatter = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }
  formatterCache.set(cacheKey, formatter)
  return formatter
}

export function formatMoney(value: number | null | undefined, currency = 'PKR', compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return formatterFor(currency, compact).format(0)
  }
  return formatterFor(currency, compact).format(value)
}

/** Signed display: expenses and outflows get a leading minus sign. */
export function formatSignedMoney(
  value: number | null | undefined,
  currency = 'PKR',
  negative = false,
): string {
  const formatted = formatMoney(value, currency)
  return negative ? `-${formatted}` : formatted
}

export function formatNumber(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits }).format(value)
}

/** Parse a user-typed amount, rejecting junk and more than two decimals. */
export function parseAmountInput(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim()
  if (cleaned === '') return null
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : null
}

/** Amounts compare equal when their minor units match. */
export function moneyEquals(left: number, right: number): boolean {
  return toMinorUnits(left) === toMinorUnits(right)
}

export function percentLabel(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`
}
