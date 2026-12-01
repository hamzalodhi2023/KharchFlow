/**
 * Smart budget alerts.
 *
 * Alerts are derived from the same budget progress the Budgets screen shows —
 * expense rows inside the budget's range, never transfers or opening balances —
 * so an alert can never disagree with the card above it.
 *
 * Every alert carries a deterministic key made of the budget, its period start
 * and the threshold. That single key is what stops the 80% alert being raised
 * twice for the same month: the notification centre dedupes unread items by
 * key, and the local alert ledger remembers everything already raised.
 */

import {
  BUDGET_ALERT_THRESHOLDS,
  type BudgetAlert,
  type BudgetAlertThreshold,
  type BudgetProgress,
} from '@spendwise/shared'
import { todayIso } from '@/lib/dates'
import { percentLabel } from '@/lib/money'

export function budgetAlertKey(
  budgetId: string,
  periodStart: string,
  threshold: number,
): string {
  return `budget:${budgetId}:${periodStart}:${threshold}`
}

/**
 * Every threshold the budget has reached in its current period, highest first.
 * A budget that jumped from 40% to 95% therefore yields both 50% and 80%, in the
 * order they were crossed.
 */
export function evaluateBudgetAlerts(
  progress: readonly BudgetProgress[],
  today: string = todayIso(),
): BudgetAlert[] {
  const alerts: BudgetAlert[] = []

  for (const budget of progress) {
    if (!budget.is_current) continue
    if (budget.start_date > today || budget.end_date < today) continue
    if (budget.amount <= 0) continue

    const usage = Math.max(0, budget.usage_percentage)
    for (const threshold of BUDGET_ALERT_THRESHOLDS) {
      if (usage < threshold) continue
      alerts.push({
        key: budgetAlertKey(budget.budget_id, budget.start_date, threshold),
        budget_id: budget.budget_id,
        budget_name: budget.name,
        category_name: budget.category_name,
        threshold,
        spent: budget.spent,
        amount: budget.amount,
        remaining: Math.max(0, budget.remaining),
        usage_percentage: usage,
        period_start: budget.start_date,
        period_end: budget.end_date,
      })
    }
  }

  return alerts.sort(
    (left, right) =>
      right.threshold - left.threshold ||
      right.usage_percentage - left.usage_percentage ||
      left.budget_name.localeCompare(right.budget_name),
  )
}

/** The highest threshold reached for one budget, or null when it is below 50%. */
export function highestAlertFor(
  alerts: readonly BudgetAlert[],
  budgetId: string,
): BudgetAlert | null {
  return alerts.find((alert) => alert.budget_id === budgetId) ?? null
}

export function thresholdLabel(threshold: BudgetAlertThreshold | number): string {
  return `${threshold}%`
}

export function alertTitle(alert: BudgetAlert): string {
  if (alert.threshold >= 100) return `${alert.budget_name} is over budget`
  return `${alert.budget_name} passed ${alert.threshold}%`
}

export function alertMessage(alert: BudgetAlert): string {
  const scope = alert.category_name ? ` (${alert.category_name})` : ''
  if (alert.threshold >= 100) {
    const over = Math.max(0, alert.spent - alert.amount)
    return `You have used ${percentLabel(alert.usage_percentage)} of this budget${scope}. ${over > 0 ? 'It is over the limit by the amount shown on the Budgets screen.' : 'The limit is now fully used.'}`
  }
  return `You have used ${percentLabel(alert.usage_percentage)} of this budget${scope}, ${percentLabel(alert.threshold)} of the limit. Spend is recalculated from your transactions.`
}
