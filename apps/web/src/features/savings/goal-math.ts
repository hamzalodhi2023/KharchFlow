/**
 * Savings goal arithmetic.
 *
 * A goal never stores "saved amount": it is the sum of its contributions, so it
 * cannot drift from the rows that produced it. Deposits add, withdrawals
 * subtract, and the result is computed in integer minor units so repeated
 * contributions never accumulate floating-point error.
 *
 * Contributions live in their own table and deliberately never become
 * transactions, which is what keeps them out of income/expense totals.
 */

import type {
  ContributionKind,
  SavingsContribution,
  SavingsGoal,
  SavingsGoalProgress,
} from '@spendwise/shared'
import { round2 } from '@/offline/derive'
import { sumMoney, toMinorUnits, fromMinorUnits } from '@/lib/money'
import { todayIso } from '@/lib/dates'

export function contributionTotal(contributions: readonly SavingsContribution[]): number {
  const minor = contributions.reduce((total, contribution) => {
    const amount = toMinorUnits(contribution.amount)
    return total + (contribution.kind === 'withdrawal' ? -amount : amount)
  }, 0)
  return fromMinorUnits(minor)
}

/**
 * A withdrawal may never exceed the money the goal has actually saved, so a
 * goal can not be driven negative by a single contribution.
 */
export function contributionAmountError(
  kind: ContributionKind,
  amount: number | string,
  saved: number,
): string | null {
  if (kind !== 'withdrawal') return null
  const value = Number(amount)
  if (!Number.isFinite(value) || value <= 0) return null
  if (toMinorUnits(value) > toMinorUnits(Math.max(0, saved))) {
    return 'You cannot withdraw more than this goal has saved.'
  }
  return null
}

export function goalProgressPercentage(saved: number, target: number): number {
  if (toMinorUnits(target) <= 0) return 0
  const percentage = (saved / target) * 100
  if (!Number.isFinite(percentage)) return 0
  return Math.min(100, Math.max(0, Math.round(percentage * 10) / 10))
}

export function deriveGoalProgress(
  goal: SavingsGoal,
  contributions: readonly SavingsContribution[],
  today: string = todayIso(),
): SavingsGoalProgress {
  const own = contributions.filter((contribution) => contribution.goal_id === goal.id)
  const saved = contributionTotal(own)
  const remaining = round2(Math.max(0, goal.target_amount - saved))

  return {
    ...goal,
    saved_amount: saved,
    remaining_amount: remaining,
    progress_percentage: goalProgressPercentage(saved, goal.target_amount),
    contribution_count: own.length,
    is_complete: saved >= goal.target_amount,
    is_overdue:
      Boolean(goal.target_date) &&
      goal.status === 'active' &&
      saved < goal.target_amount &&
      (goal.target_date as string) < today,
  }
}

/** Totals across every goal, used for the page summary. */
export function goalsSummary(goals: readonly SavingsGoalProgress[]): {
  target: number
  saved: number
  remaining: number
  activeCount: number
  completedCount: number
} {
  const active = goals.filter((goal) => goal.status !== 'archived')
  return {
    target: sumMoney(active.map((goal) => goal.target_amount)),
    saved: sumMoney(active.map((goal) => goal.saved_amount)),
    remaining: sumMoney(active.map((goal) => goal.remaining_amount)),
    activeCount: goals.filter((goal) => goal.status === 'active').length,
    completedCount: goals.filter((goal) => goal.status === 'completed').length,
  }
}

/** Latest contributions first; the mirror can return any order. */
export function sortContributions(
  contributions: readonly SavingsContribution[],
): SavingsContribution[] {
  return [...contributions].sort(
    (left, right) =>
      right.contribution_date.localeCompare(left.contribution_date) ||
      right.created_at.localeCompare(left.created_at),
  )
}
