import { z } from 'zod'
import { DATE_ONLY_REGEX, MAX_TRANSACTION_AMOUNT } from '../constants/domain'

export const isoDateSchema = z
  .string()
  .regex(DATE_ONLY_REGEX, 'Use the YYYY-MM-DD format')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`)
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  }, 'Enter a valid date')

export const uuidSchema = z.string().uuid('Select a valid option')

export const currencyCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, 'Use a 3-letter currency code such as PKR')

export const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Use a hex colour such as #F97316')

const MAX_CENTS = MAX_TRANSACTION_AMOUNT * 100

function hasAtMostTwoDecimals(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6
}

/** Positive monetary amount, at most 2 decimal places. Accepts form strings. */
export const moneySchema = z.coerce
  .number({ invalid_type_error: 'Enter an amount' })
  .finite('Enter a valid amount')
  .positive('Amount must be greater than zero')
  .max(MAX_TRANSACTION_AMOUNT, 'Amount is too large')
  .refine(hasAtMostTwoDecimals, 'Amount supports at most 2 decimal places')

/** Signed monetary amount (opening balances may be negative). */
export const signedMoneySchema = z.coerce
  .number({ invalid_type_error: 'Enter an amount' })
  .finite('Enter a valid amount')
  .min(-MAX_TRANSACTION_AMOUNT, 'Amount is too small')
  .max(MAX_TRANSACTION_AMOUNT, 'Amount is too large')
  .refine(hasAtMostTwoDecimals, 'Amount supports at most 2 decimal places')

export const nonEmptyText = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`)

export function isFirstDayOfMonth(date: string): boolean {
  return date.slice(8, 10) === '01'
}

export function isLastDayOfMonth(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return false
  const nextDay = new Date(parsed.getTime() + 86_400_000)
  return nextDay.getUTCDate() === 1
}

export function monthBounds(date: string): { start: string; end: string } {
  const [year, month] = date.split('-')
  const start = `${year}-${month}-01`
  const first = new Date(`${start}T00:00:00Z`)
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0))
  return { start, end: last.toISOString().slice(0, 10) }
}

export { MAX_CENTS }
