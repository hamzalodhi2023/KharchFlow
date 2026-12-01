/**
 * Budget alert wiring.
 *
 * The list a screen shows and the notifications the runner raises come from the
 * same pure `evaluateBudgetAlerts`, over locally mirrored rows, so an alert
 * never disagrees with the budget card and works with no network.
 */

import { useMemo } from 'react'
import type { BudgetAlert } from '@spendwise/shared'
import { useBudgetProgress } from '@/features/budgets/hooks'
import { pushNotification } from '@/features/notifications/store'
import { localBudgetProgress } from '@/offline/local'
import { alertMessage, alertTitle, evaluateBudgetAlerts } from './budget-alerts'
import { takeUnseenAlerts } from './alert-state'

export function useBudgetAlerts(): BudgetAlert[] {
  const { data } = useBudgetProgress()
  return useMemo(() => evaluateBudgetAlerts(data ?? []), [data])
}

/**
 * Raise notifications for thresholds crossed since the last check. The ledger
 * key embeds budget, period start and threshold, so re-running after every
 * transaction change cannot repeat an alert for the same period.
 */
export async function runBudgetAlertCheck(userId: string): Promise<number> {
  const progress = await localBudgetProgress(userId)
  const alerts = evaluateBudgetAlerts(progress)
  const fresh = takeUnseenAlerts(userId, alerts)

  for (const alert of fresh) {
    pushNotification({
      key: alert.key,
      tone: alert.threshold >= 100 ? 'error' : 'warning',
      title: alertTitle(alert),
      message: alertMessage(alert),
    })
  }

  return fresh.length
}
