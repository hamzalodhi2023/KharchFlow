import { describe, expect, it } from 'vitest'
import {
  addMonths,
  daysBetween,
  daysInMonth,
  formatRangeLabel,
  isValidIsoDate,
  monthBounds,
  monthsCovered,
  parseIsoDate,
} from './dates'

describe('date helpers', () => {
  it('computes month bounds including leap February', () => {
    expect(monthBounds('2024-02-10')).toEqual({ start: '2024-02-01', end: '2024-02-29' })
    expect(monthBounds('2023-02-10')).toEqual({ start: '2023-02-01', end: '2023-02-28' })
    expect(monthBounds('2026-12-31')).toEqual({ start: '2026-12-01', end: '2026-12-31' })
  })

  it('adds months without overflowing the day of month', () => {
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-01')
    expect(addMonths('2024-03-15', -3)).toBe('2023-12-01')
  })

  it('rejects impossible calendar dates', () => {
    expect(isValidIsoDate('2024-02-30')).toBe(false)
    expect(isValidIsoDate('2024-02-29')).toBe(true)
    expect(isValidIsoDate('2024-13-01')).toBe(false)
    expect(isValidIsoDate('29-02-2024')).toBe(false)
    expect(parseIsoDate('2024-02-30')).toBeNull()
  })

  it('parses dates as local calendar days, not UTC', () => {
    const parsed = parseIsoDate('2026-01-01')!
    expect(parsed.getDate()).toBe(1)
    expect(parsed.getMonth()).toBe(0)
    expect(parsed.getFullYear()).toBe(2026)
  })

  it('counts inclusive days and covered months', () => {
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(31)
    expect(monthsCovered('2026-01-01', '2026-03-31')).toBe(3)
    expect(monthsCovered('2026-01-15', '2026-01-20')).toBe(1)
  })

  it('counts days in a month', () => {
    expect(daysInMonth(2024, 1)).toBe(29)
    expect(daysInMonth(2026, 0)).toBe(31)
  })

  it('labels a date range for display', () => {
    expect(formatRangeLabel('2026-11-01', '2026-11-30')).toContain('Nov 30, 2026')
    expect(formatRangeLabel('not-a-date', 'x')).toBe('not-a-date – x')
  })
})
