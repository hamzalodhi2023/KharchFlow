import { describe, expect, it } from 'vitest'
import type { Account, Budget, Category, Transaction } from '@spendwise/shared'
import type { OfflineSnapshot } from '@/offline/db'
import { dataSignature } from './signature'

function snapshot(overrides: Partial<OfflineSnapshot> = {}): OfflineSnapshot {
  return {
    accounts: [],
    transactions: [],
    budgets: [],
    categories: [],
    recurringTransactions: [],
    savingsGoals: [],
    savingsContributions: [],
    bills: [],
    billPayments: [],
    tombstones: {
      accounts: {},
      transactions: {},
      budgets: {},
      categories: {},
      profiles: {},
      recurring_transactions: {},
      savings_goals: {},
      savings_contributions: {},
      bills: {},
      bill_payments: {},
    },
    ...overrides,
  }
}

describe('dataSignature', () => {
  it('is stable for identical data', () => {
    const rows = [{ id: 'a', updated_at: '2026-01-01T00:00:00Z' }]
    expect(dataSignature(snapshot({ accounts: rows as unknown as Account[] }))).toBe(
      dataSignature(snapshot({ accounts: rows as unknown as Account[] })),
    )
  })

  it('changes when a row is added or updated', () => {
    const base = dataSignature(snapshot())
    const added = dataSignature(
      snapshot({
        transactions: [
          { id: 't1', updated_at: '2026-01-01T00:00:00Z' },
        ] as unknown as Transaction[],
      }),
    )
    const updated = dataSignature(
      snapshot({
        transactions: [
          { id: 't1', updated_at: '2026-01-02T00:00:00Z' },
        ] as unknown as Transaction[],
      }),
    )
    expect(added).not.toBe(base)
    expect(updated).not.toBe(added)
  })

  it('tracks every synced table', () => {
    const base = '0:|0:|0:|0:'
    expect(dataSignature(snapshot())).toBe(base)
    const withBudget = snapshot({
      budgets: [{ id: 'b1', updated_at: '2026-01-01T00:00:00Z' }] as unknown as Budget[],
      categories: [{ id: 'c1', updated_at: null }] as unknown as Category[],
    })
    expect(dataSignature(withBudget)).toBe('0:|0:|1:2026-01-01T00:00:00Z|1:')
  })
})
