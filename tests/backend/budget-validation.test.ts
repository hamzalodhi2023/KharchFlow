import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { budgetSchema } from '../../packages/shared/src/validators/budget'

const validMonthly = {
  name: 'Food budget',
  amount: 2000,
  period: 'monthly' as const,
  category_id: '11111111-1111-4111-8111-111111111111',
  start_date: '2026-02-01',
  end_date: '2026-02-28',
}

describe('budgetSchema', () => {
  it('accepts a budget that covers exactly one calendar month', () => {
    expect(budgetSchema.safeParse(validMonthly).success).toBe(true)
  })

  it('accepts a monthly budget for a 31-day month and a leap February', () => {
    expect(budgetSchema.safeParse({ ...validMonthly, start_date: '2026-01-01', end_date: '2026-01-31' }).success).toBe(true)
    expect(budgetSchema.safeParse({ ...validMonthly, start_date: '2024-02-01', end_date: '2024-02-29' }).success).toBe(true)
  })

  it('rejects a monthly budget that does not start on the 1st', () => {
    const result = budgetSchema.safeParse({ ...validMonthly, start_date: '2026-02-03' })
    expect(result.success).toBe(false)
  })

  it('rejects a monthly budget that does not end on the last day', () => {
    const result = budgetSchema.safeParse({ ...validMonthly, end_date: '2026-02-15' })
    expect(result.success).toBe(false)
  })

  it('rejects a monthly budget spanning two months', () => {
    const result = budgetSchema.safeParse({ ...validMonthly, end_date: '2026-03-31' })
    expect(result.success).toBe(false)
  })

  it('allows a custom range that is not calendar aligned', () => {
    const result = budgetSchema.safeParse({
      ...validMonthly,
      period: 'custom',
      start_date: '2026-02-10',
      end_date: '2026-02-20',
    })
    expect(result.success).toBe(true)
  })

  it('rejects an end date before the start date', () => {
    const result = budgetSchema.safeParse({
      ...validMonthly,
      period: 'custom',
      start_date: '2026-02-20',
      end_date: '2026-02-10',
    })
    expect(result.success).toBe(false)
  })

  it('rejects zero, negative and over-precise amounts', () => {
    expect(budgetSchema.safeParse({ ...validMonthly, amount: 0 }).success).toBe(false)
    expect(budgetSchema.safeParse({ ...validMonthly, amount: -50 }).success).toBe(false)
    expect(budgetSchema.safeParse({ ...validMonthly, amount: 10.005 }).success).toBe(false)
    expect(budgetSchema.safeParse({ ...validMonthly, amount: 10.5 }).success).toBe(true)
  })
})

/**
 * Contract tests for the database guarantees that cannot be exercised without a
 * live connection. They fail if the overlap protection is accidentally removed
 * from the migrations, which is the regression that matters most for budgets.
 */
describe('migration budget protection contract', () => {
  const read = (file: string) => readFile(path.resolve('supabase/migrations', file), 'utf8')

  it('declares the GiST exclusion constraint that blocks overlapping budgets', async () => {
    const sql = await read('001_initial_schema.sql')
    expect(sql).toMatch(/constraint budgets_no_overlap_excl exclude using gist/i)
    expect(sql).toMatch(/budget_scope_key with =/i)
    expect(sql).toMatch(/daterange\(start_date, end_date, '\[\]'\) with &&/i)
    expect(sql).toMatch(/create extension if not exists btree_gist/i)
  })

  it('enforces calendar-month alignment for monthly budgets', async () => {
    const sql = await read('001_initial_schema.sql')
    expect(sql).toMatch(/constraint budgets_monthly_alignment_chk/i)
  })

  it('guards budget reassignment in delete_category before the update runs', async () => {
    const sql = await read('003_database_functions.sql')
    const guard = sql.indexOf('the target category already has an overlapping budget')
    const update = sql.indexOf('update public.budgets')
    expect(guard).toBeGreaterThan(-1)
    expect(update).toBeGreaterThan(-1)
    expect(guard).toBeLessThan(update)
    expect(sql).toMatch(/errcode = '23P01'/)
  })

  it('indexes budgets for the user and date lookups used by analytics', async () => {
    const sql = await read('006_indexes.sql')
    expect(sql).toMatch(/create index if not exists budgets_user_dates_idx/i)
    expect(sql).toMatch(/create index if not exists budgets_user_id_idx/i)
  })
})
