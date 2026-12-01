/**
 * Bill status and reminder keys.
 *
 * "Overdue" is derived from the due date — never stored — so it is correct the
 * moment a day passes, without a background job or a server round trip.
 *
 * A repeating bill is one row whose due date advances after payment; its
 * payment history lives in bill_payments, keyed by (bill, due date). A one-off
 * bill keeps `status = 'paid'` after it is settled.
 */

import type { Bill, BillFrequency, BillPayment, BillWithStatus } from '@spendwise/shared'
import { daysBetween, parseIsoDate, todayIso } from '@/lib/dates'
import { nextOccurrence } from '@/features/recurring/schedule'

/** Days from `today` to `dueDate`; negative means overdue. */
export function daysUntilDue(dueDate: string, today: string = todayIso()): number {
  const from = parseIsoDate(today)
  const to = parseIsoDate(dueDate)
  if (!from || !to) return 0
  return Math.round((to.getTime() - from.getTime()) / 86_400_000)
}

export function billStatusLabel(
  bill: Pick<Bill, 'status' | 'due_date' | 'frequency'>,
  today: string = todayIso(),
): 'paid' | 'unpaid' | 'overdue' {
  if (bill.status === 'paid' && bill.frequency === 'once') return 'paid'
  return daysUntilDue(bill.due_date, today) < 0 ? 'overdue' : 'unpaid'
}

export function withBillStatus(
  bill: Bill,
  payments: readonly BillPayment[],
  today: string = todayIso(),
): BillWithStatus {
  const own = payments
    .filter((payment) => payment.bill_id === bill.id)
    .sort((left, right) => right.paid_on.localeCompare(left.paid_on))
  const label = billStatusLabel(bill, today)

  return {
    ...bill,
    status_label: label,
    is_overdue: label === 'overdue',
    days_until_due: daysUntilDue(bill.due_date, today),
    last_paid_on: own[0]?.paid_on ?? null,
    payments: own,
  }
}

/** Where a repeating bill's due date moves to after this cycle is paid. */
export function advancedDueDate(
  dueDate: string,
  frequency: BillFrequency,
  anchor: string,
): string {
  if (frequency === 'once') return dueDate
  const source = frequency === 'monthly' || frequency === 'yearly' ? anchor : dueDate
  return nextOccurrence(source, frequency, dueDate)
}

export interface BillReminder {
  key: string
  billId: string
  name: string
  dueDate: string
  kind: 'due' | 'overdue'
  days: number
}

/**
 * Reminders that should exist right now. The key embeds the bill, its due date
 * and the reminder kind, so the same cycle can never remind twice — while the
 * next cycle naturally gets a new key.
 */
export function dueBillReminders(
  bills: readonly BillWithStatus[],
  today: string = todayIso(),
): BillReminder[] {
  return bills.flatMap((bill): BillReminder[] => {
    if (bill.status === 'paid') return []
    const days = daysUntilDue(bill.due_date, today)

    if (days < 0) {
      return [
        {
          key: `bill:${bill.id}:${bill.due_date}:overdue`,
          billId: bill.id,
          name: bill.name,
          dueDate: bill.due_date,
          kind: 'overdue' as const,
          days: Math.abs(days),
        },
      ]
    }

    if (days <= bill.reminder_days_before) {
      return [
        {
          key: `bill:${bill.id}:${bill.due_date}:due`,
          billId: bill.id,
          name: bill.name,
          dueDate: bill.due_date,
          kind: 'due' as const,
          days,
        },
      ]
    }

    return []
  })
}

/** Human-readable reminder window, used in the bills empty/upcoming copy. */
export function reminderWindowLabel(days: number): string {
  if (days <= 0) return 'on the due date'
  if (days === 1) return '1 day before'
  return `${days} days before`
}

/**
 * A repeating bill's due date is stored as a plain date. Moving it forward by
 * one cycle keeps the anchor day, so a bill due on the 31st lands on the last
 * day of a shorter month instead of skipping it.
 */
export function isSameMonth(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7)
}

export { daysBetween }
