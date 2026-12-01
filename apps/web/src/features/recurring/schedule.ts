/**
 * Recurrence arithmetic.
 *
 * Everything here is pure and calendar-based: an occurrence is computed from
 * the schedule's anchor (`start_date`) plus an index, never by repeatedly
 * adding to a previous result. That makes month-end behaviour stable —
 * 31 Jan → 28/29 Feb → 31 Mar — and, more importantly, makes the set of dates
 * identical every time it is computed. Duplicate prevention depends on that.
 *
 * No timers and no background workers: `planRecurringOccurrences` returns every
 * occurrence that is due up to a given day, so the app can catch up on overdue
 * occurrences the next time it opens.
 */

import type { RecurrenceFrequency, RecurringTransaction } from '@spendwise/shared'
import { parseIsoDate, toIsoDate } from '@/lib/dates'

/** Guard against a pathological schedule generating an unbounded batch. */
export const MAX_OCCURRENCES_PER_RUN = 400

function clampDay(year: number, monthIndex: number, day: number): string {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate()
  return toIsoDate(new Date(year, monthIndex, Math.min(day, lastDay)))
}

/** The occurrence at `index` (0 = start date), anchored to the start date. */
export function occurrenceAt(
  startDate: string,
  frequency: RecurrenceFrequency,
  index: number,
): string {
  const start = parseIsoDate(startDate)
  if (!start) return startDate
  const step = Math.max(0, Math.trunc(index))

  if (frequency === 'daily') {
    return toIsoDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + step))
  }
  if (frequency === 'weekly') {
    return toIsoDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + step * 7))
  }
  if (frequency === 'monthly') {
    return clampDay(start.getFullYear(), start.getMonth() + step, start.getDate())
  }
  return clampDay(start.getFullYear() + step, start.getMonth(), start.getDate())
}

/** The next occurrence after `date` for a schedule anchored on `startDate`. */
export function nextOccurrence(
  startDate: string,
  frequency: RecurrenceFrequency,
  date: string,
): string {
  const anchor = parseIsoDate(startDate)
  if (!anchor) return date
  const stepDays = frequency === 'daily' ? 1 : frequency === 'weekly' ? 7 : 0
  if (stepDays > 0) {
    const parsed = parseIsoDate(date)
    if (!parsed) return date
    return toIsoDate(new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate() + stepDays))
  }

  // Monthly/yearly: advance the index rather than the date so a clamped
  // February occurrence returns to the 31st in March.
  let index = 0
  for (; index < 4800; index += 1) {
    if (occurrenceAt(startDate, frequency, index) > date) {
      return occurrenceAt(startDate, frequency, index)
    }
  }
  return occurrenceAt(startDate, frequency, index)
}

export interface RecurrencePlan {
  /** Occurrence dates that have not been materialised yet, oldest first. */
  dates: string[]
  /** What `next_occurrence_date` should become after this run. */
  nextOccurrenceDate: string
  /** True when the schedule has generated its final occurrence. */
  finished: boolean
}

/**
 * Every occurrence from `next_occurrence_date` through `today` (inclusive),
 * bounded by the schedule's end date and `limit`.
 *
 * Cancelled schedules never produce occurrences; paused ones wait, and the
 * first day after resuming catches up on everything still owed.
 */
export function planRecurringOccurrences(
  schedule: Pick<
    RecurringTransaction,
    'frequency' | 'start_date' | 'end_date' | 'next_occurrence_date' | 'status'
  >,
  today: string,
  limit = MAX_OCCURRENCES_PER_RUN,
): RecurrencePlan {
  if (schedule.status !== 'active') {
    return {
      dates: [],
      nextOccurrenceDate: schedule.next_occurrence_date,
      finished: false,
    }
  }

  const end = schedule.end_date ?? null
  const lastAllowed = end && end < today ? end : today

  // Only apply the `from` filter when next_occurrence_date is in the future
  // relative to today — that signals a genuine resume. Otherwise we generate
  // from start_date so the batch limit caps the output correctly.
  const scheduleFrom = schedule.next_occurrence_date > today
    ? schedule.next_occurrence_date
    : schedule.start_date

  const dates: string[] = []
  let index = 0

  // When `from` is far ahead of `start_date`, iterating from zero would
  // exceed the guard limit before reaching it. Compute the starting index
  // directly so a long-running schedule still catches up in one pass.
  if (scheduleFrom > schedule.start_date) {
    const start = parseIsoDate(schedule.start_date)
    const first = parseIsoDate(scheduleFrom)
    if (start && first) {
      if (schedule.frequency === 'daily') {
        index = Math.max(0, Math.round((first.getTime() - start.getTime()) / 86400000))
      } else if (schedule.frequency === 'weekly') {
        index = Math.max(0, Math.round((first.getTime() - start.getTime()) / (86400000 * 7)))
      } else if (schedule.frequency === 'monthly') {
        index = Math.max(0, (first.getFullYear() - start.getFullYear()) * 12 + (first.getMonth() - start.getMonth()))
      } else {
        index = Math.max(0, first.getFullYear() - start.getFullYear())
      }
    }
  }

  // Walk the anchor sequence; skip occurrences already processed.
  let iterations = 0
  while (iterations < 4800 && dates.length < limit) {
    const cursor = occurrenceAt(schedule.start_date, schedule.frequency, index)
    if (lastAllowed && cursor > lastAllowed) break
    if (cursor >= scheduleFrom) dates.push(cursor)
    index += 1
    iterations += 1
  }

  const next = occurrenceAt(schedule.start_date, schedule.frequency, index)
  return {
    dates,
    nextOccurrenceDate: next,
    finished: Boolean(end) && next > (end as string) && dates.length === 0,
  }
}

/** The next few future occurrences, used for the "upcoming" list. */
export function upcomingOccurrences(
  schedule: Pick<RecurringTransaction, 'frequency' | 'start_date' | 'end_date' | 'next_occurrence_date'>,
  today: string,
  count = 3,
): string[] {
  const end = schedule.end_date
  const result: string[] = []
  let cursor = schedule.next_occurrence_date > today ? schedule.next_occurrence_date : today

  for (let index = 0; index < 4800 && result.length < count; index += 1) {
    const candidate = occurrenceAt(schedule.start_date, schedule.frequency, index)
    if (candidate < cursor) continue
    if (end && candidate > end) break
    result.push(candidate)
    cursor = nextOccurrence(schedule.start_date, schedule.frequency, candidate)
  }

  return result
}
