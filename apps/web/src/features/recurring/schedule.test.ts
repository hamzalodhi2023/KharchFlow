import { describe, expect, it } from 'vitest'
import type { RecurringTransaction } from '@spendwise/shared'
import { deterministicUuid, occurrenceTransactionId } from '@/lib/deterministic-id'
import {
  occurrenceAt,
  planRecurringOccurrences,
  upcomingOccurrences,
} from './schedule'

type PlanInput = Pick<
  RecurringTransaction,
  'frequency' | 'start_date' | 'end_date' | 'next_occurrence_date' | 'status'
>

function schedule(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    frequency: 'daily',
    start_date: '2026-01-01',
    end_date: null,
    next_occurrence_date: '2026-01-01',
    status: 'active',
    ...overrides,
  }
}

describe('occurrenceAt', () => {
  it('keeps the anchor day and clamps to the last day of a shorter month', () => {
    expect(occurrenceAt('2026-01-31', 'monthly', 0)).toBe('2026-01-31')
    expect(occurrenceAt('2026-01-31', 'monthly', 1)).toBe('2026-02-28')
    // The clamped February must not shift the sequence: March is the 31st again.
    expect(occurrenceAt('2026-01-31', 'monthly', 2)).toBe('2026-03-31')
  })

  it('handles leap days for yearly schedules', () => {
    expect(occurrenceAt('2024-02-29', 'yearly', 1)).toBe('2025-02-28')
    expect(occurrenceAt('2024-02-29', 'yearly', 4)).toBe('2028-02-29')
  })

  it('steps daily and weekly by whole days', () => {
    expect(occurrenceAt('2026-03-01', 'daily', 3)).toBe('2026-03-04')
    expect(occurrenceAt('2026-03-01', 'weekly', 2)).toBe('2026-03-15')
  })
})

describe('planRecurringOccurrences', () => {
  it('catches up every overdue daily occurrence exactly once', () => {
    const plan = planRecurringOccurrences(schedule(), '2026-01-03')
    expect(plan.dates).toEqual(['2026-01-01', '2026-01-02', '2026-01-03'])
    expect(plan.nextOccurrenceDate).toBe('2026-01-04')
  })

  it('resumes from next_occurrence_date, so a second run creates nothing', () => {
    const first = planRecurringOccurrences(schedule(), '2026-01-03')
    const second = planRecurringOccurrences(
      schedule({ next_occurrence_date: first.nextOccurrenceDate }),
      '2026-01-03',
    )
    expect(second.dates).toEqual([])
    expect(second.nextOccurrenceDate).toBe('2026-01-04')
  })

  it('never generates an occurrence for a paused or cancelled schedule', () => {
    expect(planRecurringOccurrences(schedule({ status: 'paused' }), '2026-06-01').dates).toEqual([])
    expect(planRecurringOccurrences(schedule({ status: 'cancelled' }), '2026-06-01').dates).toEqual([])
  })

  it('stops at the end date', () => {
    const plan = planRecurringOccurrences(
      schedule({ end_date: '2026-01-02', next_occurrence_date: '2026-01-01' }),
      '2026-01-10',
    )
    expect(plan.dates).toEqual(['2026-01-01', '2026-01-02'])
    expect(plan.nextOccurrenceDate).toBe('2026-01-03')
  })

  it('respects the batch limit instead of generating without bound', () => {
    const plan = planRecurringOccurrences(schedule({ start_date: '2000-01-01' }), '2026-01-01', 5)
    expect(plan.dates).toHaveLength(5)
  })
})

describe('occurrence identity', () => {
  it('derives a valid, stable UUID from a schedule and date', () => {
    const id = occurrenceTransactionId('11111111-1111-4111-8111-111111111111', '2026-03-01')
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(occurrenceTransactionId('11111111-1111-4111-8111-111111111111', '2026-03-01')).toBe(id)
  })

  it('gives different dates and different schedules different ids', () => {
    const base = occurrenceTransactionId('schedule-a', '2026-03-01')
    expect(occurrenceTransactionId('schedule-a', '2026-03-02')).not.toBe(base)
    expect(occurrenceTransactionId('schedule-b', '2026-03-01')).not.toBe(base)
  })

  it('produces a UUID-shaped value for arbitrary parts', () => {
    expect(deterministicUuid('contribution', 'goal', '2026-01-01')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
  })
})

describe('upcomingOccurrences', () => {
  it('lists the next occurrences without generating anything', () => {
    expect(
      upcomingOccurrences(
        {
          frequency: 'monthly',
          start_date: '2026-01-31',
          end_date: null,
          next_occurrence_date: '2026-02-01',
        },
        '2026-02-01',
        3,
      ),
    ).toEqual(['2026-02-28', '2026-03-31', '2026-04-30'])
  })
})
