import { describe, expect, it } from 'vitest'
import type { SavingsContribution, SavingsGoal } from '@spendwise/shared'
import {
  contributionAmountError,
  contributionTotal,
  deriveGoalProgress,
  goalProgressPercentage,
  goalsSummary,
  sortContributions,
} from './goal-math'

function goal(overrides: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: 'goal-1',
    user_id: 'user-1',
    name: 'Trip',
    description: null,
    target_amount: 1000,
    currency: 'PKR',
    target_date: null,
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function contribution(overrides: Partial<SavingsContribution> = {}): SavingsContribution {
  return {
    id: 'c1',
    user_id: 'user-1',
    goal_id: 'goal-1',
    amount: 100,
    kind: 'deposit',
    contribution_date: '2026-01-10',
    note: null,
    idempotency_key: 'key-1',
    created_at: '2026-01-10T00:00:00Z',
    updated_at: '2026-01-10T00:00:00Z',
    ...overrides,
  }
}

describe('contributionTotal', () => {
  it('adds deposits and subtracts withdrawals without float drift', () => {
    const total = contributionTotal([
      contribution({ amount: 0.1 }),
      contribution({ id: 'c2', amount: 0.2 }),
      contribution({ id: 'c3', amount: 0.3, kind: 'withdrawal' }),
    ])
    expect(total).toBe(0)
  })

  it('is zero for a goal with no contributions', () => {
    expect(contributionTotal([])).toBe(0)
  })
})

describe('deriveGoalProgress', () => {
  it('reports saved, remaining and percentage from contributions', () => {
    const progress = deriveGoalProgress(goal(), [
      contribution({ amount: 400 }),
      contribution({ id: 'c2', amount: 300 }),
    ])
    expect(progress.saved_amount).toBe(700)
    expect(progress.remaining_amount).toBe(300)
    expect(progress.progress_percentage).toBe(70)
    expect(progress.contribution_count).toBe(2)
    expect(progress.is_complete).toBe(false)
  })

  it('clamps the bar but still reports completion when over the target', () => {
    const progress = deriveGoalProgress(goal(), [contribution({ amount: 1200 })])
    expect(progress.progress_percentage).toBe(100)
    expect(progress.remaining_amount).toBe(0)
    expect(progress.is_complete).toBe(true)
  })

  it('does not let a withdrawal take the progress below zero', () => {
    const progress = deriveGoalProgress(goal(), [contribution({ amount: 50, kind: 'withdrawal' })])
    expect(progress.saved_amount).toBe(-50)
    expect(progress.progress_percentage).toBe(0)
  })

  it('flags an active goal whose target date has passed', () => {
    const overdue = deriveGoalProgress(
      goal({ target_date: '2026-02-01' }),
      [contribution({ amount: 100 })],
      '2026-02-10',
    )
    expect(overdue.is_overdue).toBe(true)
  })

  it('does not flag a completed or archived goal as overdue', () => {
    expect(
      deriveGoalProgress(goal({ target_date: '2026-02-01', status: 'archived' }), [], '2026-03-01')
        .is_overdue,
    ).toBe(false)
    expect(
      deriveGoalProgress(goal({ target_date: '2026-02-01' }), [contribution({ amount: 1000 })], '2026-03-01')
        .is_overdue,
    ).toBe(false)
  })

  it('returns 0% for a target that is not positive', () => {
    expect(goalProgressPercentage(100, 0)).toBe(0)
  })
})

describe('goalsSummary', () => {
  it('totals non-archived goals and counts statuses', () => {
    const summary = goalsSummary([
      deriveGoalProgress(goal({ id: 'a' }), [contribution({ goal_id: 'a', amount: 250 })]),
      deriveGoalProgress(goal({ id: 'b', target_amount: 500, status: 'completed' }), [
        contribution({ id: 'c2', goal_id: 'b', amount: 500 }),
      ]),
      deriveGoalProgress(goal({ id: 'c', target_amount: 100, status: 'archived' }), []),
    ])
    expect(summary.target).toBe(1500)
    expect(summary.saved).toBe(750)
    expect(summary.remaining).toBe(750)
    expect(summary.activeCount).toBe(1)
    expect(summary.completedCount).toBe(1)
  })
})

describe('contributionAmountError', () => {
  it('allows withdrawals up to the saved amount', () => {
    expect(contributionAmountError('withdrawal', 1000, 1000)).toBeNull()
    expect(contributionAmountError('withdrawal', 250.5, 1000)).toBeNull()
  })

  it('rejects a withdrawal larger than the saved amount', () => {
    expect(contributionAmountError('withdrawal', 2000, 1000)).toMatch(/cannot withdraw/i)
    expect(contributionAmountError('withdrawal', 0.01, 0)).toMatch(/cannot withdraw/i)
  })

  it('never restricts deposits', () => {
    expect(contributionAmountError('deposit', 2000, 1000)).toBeNull()
  })
})

describe('sortContributions', () => {
  it('returns newest first', () => {
    const sorted = sortContributions([
      contribution({ id: 'old', contribution_date: '2026-01-01' }),
      contribution({ id: 'new', contribution_date: '2026-02-01' }),
    ])
    expect(sorted.map((row) => row.id)).toEqual(['new', 'old'])
  })
})
