import { describe, expect, it } from 'vitest'
import type { Account, Budget, Category, Transaction } from '@spendwise/shared'
import {
  deriveAccountBalances,
  deriveBudgetProgress,
  deriveCategoryBreakdown,
  deriveFinancialSummary,
  deriveMonthlyTrends,
  deriveTotalBalance,
  sumOpeningBalances,
} from './derive'

const category: Category = {
  id: 'cat-food',
  user_id: 'user-1',
  name: 'Food',
  type: 'expense',
  color: '#F97316',
  icon: 'utensils',
  is_default: true,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
}

const incomeCategory: Category = {
  ...category,
  id: 'cat-salary',
  name: 'Salary',
  type: 'income',
  icon: 'briefcase',
}

function account(overrides: Partial<Account> = {}): Account {
  return {
    id: 'acc-cash',
    user_id: 'user-1',
    name: 'Cash',
    account_type: 'cash',
    opening_balance: 1000,
    opening_date: '2026-01-01',
    currency: 'PKR',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function transaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    user_id: 'user-1',
    account_id: 'acc-cash',
    transfer_account_id: null,
    category_id: 'cat-food',
    title: 'Lunch',
    amount: 200,
    type: 'expense',
    description: null,
    payment_method: 'cash',
    transaction_date: '2026-01-05',
    notes: null,
    created_at: '2026-01-05T00:00:00.000Z',
    updated_at: '2026-01-05T00:00:00.000Z',
    ...overrides,
  }
}

describe('deriveAccountBalances', () => {
  it('adds movements on or after the opening date and ignores older rows', () => {
    const [balance] = deriveAccountBalances(
      [account()],
      [
        transaction({ id: 'before', transaction_date: '2025-12-01', amount: 50 }),
        transaction(),
      ],
    )

    expect(balance?.opening_balance).toBe(1000)
    expect(balance?.current_balance).toBe(800)
    expect(balance?.expense_total).toBe(200)
    expect(balance?.transaction_count).toBe(1)
  })

  it('never counts the opening balance as income', () => {
    const [balance] = deriveAccountBalances([account({ opening_balance: 5000 })], [])
    expect(balance?.income_total).toBe(0)
    expect(balance?.current_balance).toBe(5000)
  })

  it('moves transfers between accounts without inflating income or expenses', () => {
    const cash = account()
    const bank = account({ id: 'acc-bank', name: 'Bank', opening_balance: 0 })
    const transfer = transaction({
      id: 'tx-transfer',
      type: 'transfer',
      amount: 300,
      category_id: null,
      payment_method: null,
      account_id: 'acc-cash',
      transfer_account_id: 'acc-bank',
    })

    const balances = deriveAccountBalances([cash, bank], [transfer])
    const cashBalance = balances.find((row) => row.account_id === 'acc-cash')
    const bankBalance = balances.find((row) => row.account_id === 'acc-bank')

    expect(cashBalance?.current_balance).toBe(700)
    expect(cashBalance?.income_total).toBe(0)
    expect(cashBalance?.expense_total).toBe(0)
    expect(bankBalance?.current_balance).toBe(300)
    expect(bankBalance?.transfer_in_total).toBe(300)
  })

  it('sums opening balances for the dashboard card', () => {
    const balances = deriveAccountBalances(
      [account(), account({ id: 'acc-bank', name: 'Bank', opening_balance: 250.5 })],
      [],
    )
    expect(sumOpeningBalances(balances)).toBe(1250.5)
    expect(deriveTotalBalance(balances)).toBe(1250.5)
  })
})

describe('deriveFinancialSummary', () => {
  it('reports transaction income and expenses only for the range', () => {
    const summary = deriveFinancialSummary(
      [
        transaction({ id: 'in', type: 'income', category_id: incomeCategory.id, amount: 5000 }),
        transaction({ id: 'out', amount: 1200 }),
        transaction({ id: 'outside', transaction_date: '2025-12-31', amount: 999 }),
        transaction({
          id: 'transfer',
          type: 'transfer',
          amount: 400,
          category_id: null,
          transfer_account_id: 'acc-bank',
        }),
      ],
      '2026-01-01',
      '2026-01-31',
    )

    expect(summary.total_income).toBe(5000)
    expect(summary.total_expenses).toBe(1200)
    expect(summary.net_savings).toBe(3800)
    expect(summary.savings_rate).toBe(76)
    expect(summary.transaction_count).toBe(2)
  })
})

describe('deriveCategoryBreakdown', () => {
  it('groups by category and computes shares', () => {
    const rows = deriveCategoryBreakdown(
      [
        transaction({ id: 'a', amount: 300 }),
        transaction({ id: 'b', amount: 100 }),
      ],
      [category],
      '2026-01-01',
      '2026-01-31',
      'expense',
    )

    expect(rows).toHaveLength(1)
    expect(rows[0]?.total).toBe(400)
    expect(rows[0]?.transaction_count).toBe(2)
    expect(rows[0]?.share_percentage).toBe(100)
  })
})

describe('deriveBudgetProgress', () => {
  it('derives spend, remaining and usage from expenses in the window', () => {
    const budget: Budget = {
      id: 'budget-1',
      user_id: 'user-1',
      category_id: 'cat-food',
      name: 'Food budget',
      amount: 1000,
      period: 'monthly',
      start_date: '2026-01-01',
      end_date: '2026-01-31',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    }

    const [progress] = deriveBudgetProgress(
      [budget],
      [category],
      [
        transaction({ amount: 300 }),
        transaction({ id: 'other', transaction_date: '2026-02-02', amount: 500 }),
      ],
      '2026-01-15',
    )

    expect(progress?.spent).toBe(300)
    expect(progress?.remaining).toBe(700)
    expect(progress?.usage_percentage).toBe(30)
    expect(progress?.is_overspent).toBe(false)
    expect(progress?.is_current).toBe(true)
    expect(progress?.category_name).toBe('Food')
  })
})

describe('deriveMonthlyTrends', () => {
  it('returns a dense series that ends with the current month', () => {
    const rows = deriveMonthlyTrends(
      [transaction({ amount: 200 })],
      3,
      '2026-01-20',
    )

    expect(rows.map((row) => row.month_start)).toEqual(['2025-11-01', '2025-12-01', '2026-01-01'])
    expect(rows.at(-1)?.expenses).toBe(200)
    expect(rows[0]?.income).toBe(0)
  })
})
