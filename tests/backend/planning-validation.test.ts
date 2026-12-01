import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { billSchema } from '../../packages/shared/src/validators/bills'
import { recurringTransactionSchema } from '../../packages/shared/src/validators/recurring'
import {
  savingsContributionSchema,
  savingsGoalSchema,
} from '../../packages/shared/src/validators/savings'

const UUID = '11111111-1111-4111-8111-111111111111'
const UUID2 = '22222222-2222-4222-8222-222222222222'

const validSchedule = {
  title: 'Rent',
  amount: 900,
  type: 'expense' as const,
  account_id: UUID,
  category_id: UUID2,
  frequency: 'monthly' as const,
  start_date: '2026-03-01',
  end_date: null,
}

describe('recurringTransactionSchema', () => {
  it('accepts a monthly expense schedule', () => {
    expect(recurringTransactionSchema.safeParse(validSchedule).success).toBe(true)
  })

  it('rejects a transfer, because a schedule only creates one row', () => {
    expect(
      recurringTransactionSchema.safeParse({ ...validSchedule, type: 'transfer' }).success,
    ).toBe(false)
  })

  it('rejects an end date before the start date', () => {
    const result = recurringTransactionSchema.safeParse({
      ...validSchedule,
      end_date: '2026-02-01',
    })
    expect(result.success).toBe(false)
  })
})

describe('savingsGoalSchema and contributions', () => {
  it('requires a positive target and a 3-letter currency', () => {
    const goal = {
      name: 'Trip',
      target_amount: 1000,
      currency: 'PKR',
      target_date: '2026-12-01',
    }
    expect(savingsGoalSchema.safeParse(goal).success).toBe(true)
    expect(savingsGoalSchema.safeParse({ ...goal, target_amount: 0 }).success).toBe(false)
    expect(savingsGoalSchema.safeParse({ ...goal, currency: 'rupees' }).success).toBe(false)
  })

  it('rejects a zero or negative contribution and an unknown kind', () => {
    const contribution = {
      goal_id: UUID,
      amount: 100,
      kind: 'deposit' as const,
      contribution_date: '2026-03-01',
    }
    expect(savingsContributionSchema.safeParse(contribution).success).toBe(true)
    expect(savingsContributionSchema.safeParse({ ...contribution, amount: 0 }).success).toBe(false)
    expect(
      savingsContributionSchema.safeParse({ ...contribution, kind: 'transfer' }).success,
    ).toBe(false)
  })
})

describe('billSchema', () => {
  const validBill = {
    name: 'Electricity',
    amount: null,
    currency: 'PKR',
    due_date: '2026-03-10',
    frequency: 'monthly' as const,
    reminder_days_before: 3,
  }

  it('accepts a bill without an amount', () => {
    expect(billSchema.safeParse(validBill).success).toBe(true)
  })

  it('rejects a reminder window outside 0–30 days', () => {
    expect(billSchema.safeParse({ ...validBill, reminder_days_before: 31 }).success).toBe(false)
    expect(billSchema.safeParse({ ...validBill, reminder_days_before: -1 }).success).toBe(false)
  })
})

describe('migration 011', () => {
  it('enables RLS on every new table and keeps duplicate guards', async () => {
    const sql = await readFile(
      path.join(process.cwd(), 'supabase/migrations/011_recurring_goals_bills.sql'),
      'utf8',
    )

    for (const table of [
      'recurring_transactions',
      'savings_goals',
      'savings_contributions',
      'bills',
      'bill_payments',
    ]) {
      expect(sql).toMatch(
        new RegExp(`alter table public\\.${table} enable row level security`, 'i'),
      )
      expect(sql).toMatch(new RegExp(`create policy ${table}_select_own`, 'i'))
    }

    expect(sql).toMatch(/savings_contributions_idempotency_unique unique \(user_id, idempotency_key\)/i)
    expect(sql).toMatch(/bill_payments_due_unique unique \(user_id, bill_id, due_date\)/i)
    expect(sql).toMatch(/using \(user_id = \(select auth\.uid\(\)\)\)/i)
    // No service-role usage inside a migration.
    expect(sql).not.toMatch(/service_role/i)
  })
})
