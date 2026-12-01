import { beforeEach, describe, expect, it } from 'vitest'
import type { BudgetProgress } from '@spendwise/shared'
import { resetAlertLedger, takeUnseenAlerts } from './alert-state'
import { budgetAlertKey, evaluateBudgetAlerts } from './budget-alerts'

function progress(overrides: Partial<BudgetProgress> = {}): BudgetProgress {
  return {
    budget_id: 'budget-1',
    user_id: 'user-1',
    name: 'Food',
    category_id: null,
    category_name: null,
    category_color: null,
    category_icon: null,
    amount: 1000,
    period: 'monthly',
    start_date: '2026-03-01',
    end_date: '2026-03-31',
    spent: 0,
    remaining: 1000,
    usage_percentage: 0,
    is_overspent: false,
    is_current: true,
    created_at: '2026-03-01T00:00:00Z',
    updated_at: '2026-03-01T00:00:00Z',
    ...overrides,
  }
}

const TODAY = '2026-03-15'

beforeEach(() => {
  window.localStorage.clear()
})

describe('evaluateBudgetAlerts', () => {
  it('raises nothing below the first threshold', () => {
    expect(evaluateBudgetAlerts([progress({ usage_percentage: 49.9, spent: 499 })], TODAY)).toEqual([])
  })

  it('raises the 50% threshold once spending reaches it', () => {
    const alerts = evaluateBudgetAlerts([progress({ usage_percentage: 50, spent: 500, remaining: 500 })], TODAY)
    expect(alerts).toHaveLength(1)
    expect(alerts[0]?.threshold).toBe(50)
    expect(alerts[0]?.remaining).toBe(500)
  })

  it('raises every threshold crossed, highest first', () => {
    const alerts = evaluateBudgetAlerts(
      [progress({ usage_percentage: 85, spent: 850, remaining: 150 })],
      TODAY,
    )
    expect(alerts.map((alert) => alert.threshold)).toEqual([80, 50])
  })

  it('raises all three thresholds for an overspent budget', () => {
    const alerts = evaluateBudgetAlerts(
      [progress({ usage_percentage: 120, spent: 1200, remaining: -200, is_overspent: true })],
      TODAY,
    )
    expect(alerts.map((alert) => alert.threshold)).toEqual([100, 80, 50])
    expect(alerts[0]?.remaining).toBe(0)
  })

  it('ignores budgets that do not cover today or have no limit', () => {
    expect(
      evaluateBudgetAlerts(
        [
          progress({ is_current: false, usage_percentage: 90 }),
          progress({ start_date: '2026-04-01', end_date: '2026-04-30', usage_percentage: 90 }),
          progress({ amount: 0, usage_percentage: 0 }),
        ],
        TODAY,
      ),
    ).toEqual([])
  })
})

describe('alert dedupication', () => {
  it('keys an alert by budget, period start and threshold', () => {
    expect(budgetAlertKey('b1', '2026-03-01', 80)).toBe('budget:b1:2026-03-01:80')
  })

  it('raises each threshold once per period, across reloads', () => {
    const alerts = evaluateBudgetAlerts([progress({ usage_percentage: 85, spent: 850 })], TODAY)
    expect(takeUnseenAlerts('user-1', alerts)).toHaveLength(2)
    // A reload or another tab re-reads the same ledger and raises nothing.
    expect(takeUnseenAlerts('user-1', alerts)).toEqual([])
  })

  it('raises the same threshold again in a new period', () => {
    const march = evaluateBudgetAlerts([progress({ usage_percentage: 85 })], TODAY)
    takeUnseenAlerts('user-1', march)

    const april = evaluateBudgetAlerts(
      [progress({ usage_percentage: 85, start_date: '2026-04-01', end_date: '2026-04-30' })],
      '2026-04-15',
    )
    expect(takeUnseenAlerts('user-1', april)).toHaveLength(2)
  })

  it('keeps users independent', () => {
    const alerts = evaluateBudgetAlerts([progress({ usage_percentage: 60 })], TODAY)
    expect(takeUnseenAlerts('user-a', alerts)).toHaveLength(1)
    expect(takeUnseenAlerts('user-b', alerts)).toHaveLength(1)
    resetAlertLedger('user-a')
    expect(takeUnseenAlerts('user-a', alerts)).toHaveLength(1)
  })
})
