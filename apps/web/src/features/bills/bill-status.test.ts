import { beforeEach, describe, expect, it } from 'vitest'
import type { Bill, BillPayment } from '@spendwise/shared'
import {
  advancedDueDate,
  billStatusLabel,
  daysUntilDue,
  dueBillReminders,
  withBillStatus,
} from './bill-status'
import {
  readRaisedReminderKeys,
  resetReminderLedger,
  takeUnseenReminderKeys,
} from './reminder-state'

function bill(overrides: Partial<Bill> = {}): Bill {
  return {
    id: 'bill-1',
    user_id: 'user-1',
    name: 'Electricity',
    category_id: null,
    amount: 150,
    currency: 'PKR',
    due_date: '2026-03-10',
    frequency: 'monthly',
    reminder_days_before: 3,
    status: 'unpaid',
    notes: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function payment(overrides: Partial<BillPayment> = {}): BillPayment {
  return {
    id: 'p1',
    user_id: 'user-1',
    bill_id: 'bill-1',
    due_date: '2026-03-10',
    amount: 150,
    paid_on: '2026-03-09',
    idempotency_key: 'bill:bill-1:2026-03-10',
    created_at: '2026-03-09T00:00:00Z',
    ...overrides,
  }
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('bill due dates', () => {
  it('counts days to the due date and goes negative once overdue', () => {
    expect(daysUntilDue('2026-03-10', '2026-03-07')).toBe(3)
    expect(daysUntilDue('2026-03-10', '2026-03-10')).toBe(0)
    expect(daysUntilDue('2026-03-10', '2026-03-12')).toBe(-2)
  })

  it('derives overdue from the due date without storing it', () => {
    expect(billStatusLabel(bill(), '2026-03-12')).toBe('overdue')
    expect(billStatusLabel(bill(), '2026-03-08')).toBe('unpaid')
  })

  it('treats a settled one-off bill as paid, but keeps a repeating bill on its next cycle', () => {
    expect(billStatusLabel(bill({ frequency: 'once', status: 'paid' }), '2026-12-31')).toBe('paid')
    expect(billStatusLabel(bill({ frequency: 'monthly', status: 'paid' }), '2026-03-12')).toBe(
      'overdue',
    )
  })

  it('advances a repeating bill from its anchor without skipping short months', () => {
    expect(advancedDueDate('2026-01-31', 'monthly', '2026-01-31')).toBe('2026-02-28')
    expect(advancedDueDate('2026-03-08', 'weekly', '2026-03-01')).toBe('2026-03-15')
    expect(advancedDueDate('2026-03-01', 'yearly', '2026-03-01')).toBe('2027-03-01')
    expect(advancedDueDate('2026-03-01', 'once', '2026-03-01')).toBe('2026-03-01')
  })
})

describe('withBillStatus', () => {
  it('attaches payments and the last paid date', () => {
    const row = withBillStatus(
      bill(),
      [payment(), payment({ id: 'p2', due_date: '2026-02-10', paid_on: '2026-02-08' })],
      '2026-03-05',
    )
    expect(row.payments).toHaveLength(2)
    expect(row.last_paid_on).toBe('2026-03-09')
    expect(row.is_overdue).toBe(false)
  })
})

describe('dueBillReminders', () => {
  it('reminds inside the configured window and when overdue', () => {
    const soon = dueBillReminders([withBillStatus(bill({ due_date: '2026-03-12' }), [], '2026-03-10')], '2026-03-10')
    expect(soon).toHaveLength(1)
    expect(soon[0]?.kind).toBe('due')
    expect(soon[0]?.days).toBe(2)

    const late = dueBillReminders([withBillStatus(bill({ due_date: '2026-03-01' }), [], '2026-03-10')], '2026-03-10')
    expect(late[0]?.kind).toBe('overdue')
    expect(late[0]?.days).toBe(9)
  })

  it('does not remind before the window or for a paid one-off bill', () => {
    const far = dueBillReminders([withBillStatus(bill({ due_date: '2026-04-10' }), [], '2026-03-10')], '2026-03-10')
    expect(far).toEqual([])
    const paid = dueBillReminders([
      withBillStatus(bill({ frequency: 'once', status: 'paid', due_date: '2026-03-01' }), [], '2026-03-10'),
    ], '2026-03-10')
    expect(paid).toEqual([])
  })

  it('uses a deterministic key per bill, due date and kind', () => {
    const reminders = dueBillReminders([
      withBillStatus(bill({ due_date: '2026-03-01' }), [], '2026-03-10'),
    ])
    expect(reminders[0]?.key).toBe('bill:bill-1:2026-03-01:overdue')
  })
})

describe('reminder deduplication', () => {
  it('raises the same cycle once and the next cycle again', () => {
    expect(takeUnseenReminderKeys('user-1', ['bill:bill-1:2026-03-01:overdue'])).toHaveLength(1)
    expect(takeUnseenReminderKeys('user-1', ['bill:bill-1:2026-03-01:overdue'])).toEqual([])
    expect(takeUnseenReminderKeys('user-1', ['bill:bill-1:2026-04-01:due'])).toHaveLength(1)
    expect(readRaisedReminderKeys('user-1')).toHaveLength(2)
  })

  it('can be reset for a user without touching another user', () => {
    takeUnseenReminderKeys('user-a', ['k1'])
    takeUnseenReminderKeys('user-b', ['k1'])
    resetReminderLedger('user-a')
    expect(takeUnseenReminderKeys('user-a', ['k1'])).toHaveLength(1)
    expect(takeUnseenReminderKeys('user-b', ['k1'])).toEqual([])
  })
})
