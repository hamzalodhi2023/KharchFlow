/**
 * Catch-up for recurring transactions.
 *
 * There is no background scheduler and no dependency on a tab staying open.
 * Every time the app starts (and whenever it regains focus or connectivity) the
 * processor looks at each active schedule, creates every occurrence that is due
 * up to today, and advances `next_occurrence_date`.
 *
 * Safety comes from three independent layers:
 *   1. the local mirror already contains the advanced date before the next run
 *   2. each occurrence's transaction id is derived from (schedule, date), so a
 *      duplicate insert fails on the primary key instead of adding a row
 *   3. the processor is single-flight per user, so overlap from React effects
 *      cannot start two runs
 */

import type { RecurringTransaction } from '@spendwise/shared'
import { getAll } from '@/offline/db'
import { isDuplicateError } from '@/offline/errors'
import { localRecurringTransactions } from '@/offline/local'
import { occurrenceTransactionId } from '@/lib/deterministic-id'
import { todayIso } from '@/lib/dates'
import { pushNotification } from '@/features/notifications/store'
import { createRecurringOccurrence, recordRecurringRun } from '@/services/recurring'
import { planRecurringOccurrences } from './schedule'

export interface RecurringRunResult {
  created: number
  schedules: number
  failed: number
}

const inflight = new Map<string, Promise<RecurringRunResult>>()

async function run(userId: string, today: string): Promise<RecurringRunResult> {
  const [schedules, transactions] = await Promise.all([
    localRecurringTransactions(userId),
    getAll<{ id: string }>(userId, 'transactions'),
  ])
  const known = new Set(transactions.map((row) => row.id))

  let created = 0
  let failed = 0

  for (const schedule of schedules) {
    if (schedule.status !== 'active') continue
    const plan = planRecurringOccurrences(schedule, today)
    if (plan.dates.length === 0) continue

    try {
      for (const date of plan.dates) {
        const id = occurrenceTransactionId(schedule.id, date)
        if (known.has(id)) continue
        await createRecurringOccurrence(schedule, date)
        known.add(id)
        created += 1
      }

      const lastGenerated = plan.dates[plan.dates.length - 1] ?? schedule.last_run_on ?? today
      await recordRecurringRun(schedule.id, plan.nextOccurrenceDate, lastGenerated)
    } catch (error) {
      // A duplicate means the occurrence already exists — success, not failure.
      if (isDuplicateError(error)) continue
      failed += 1
    }
  }

  if (created > 0) {
    pushNotification({
      key: `recurring-run:${today}:${created}`,
      tone: 'success',
      title: 'Recurring transactions added',
      message:
        created === 1
          ? '1 scheduled transaction was recorded. Amounts and budgets were updated.'
          : `${created} scheduled transactions were recorded. Amounts and budgets were updated.`,
    })
  }

  return { created, schedules: schedules.length, failed }
}

export function processDueRecurring(
  userId: string,
  today: string = todayIso(),
): Promise<RecurringRunResult> {
  const existing = inflight.get(userId)
  if (existing) return existing
  const task = run(userId, today).finally(() => inflight.delete(userId))
  inflight.set(userId, task)
  return task
}

/** Test-only: forget in-flight runs between cases. */
export function resetRecurringProcessorForTests(): void {
  inflight.clear()
}

/** Upcoming occurrences for the list, without generating anything. */
export function scheduleIsDue(schedule: RecurringTransaction, today: string = todayIso()): boolean {
  return (
    schedule.status === 'active' &&
    schedule.next_occurrence_date <= today &&
    (schedule.end_date === null || schedule.next_occurrence_date <= schedule.end_date)
  )
}
