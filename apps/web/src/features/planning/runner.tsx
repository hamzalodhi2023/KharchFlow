/**
 * Catch-up runner for the planning features.
 *
 * Deterministic, not timer-driven: it runs once when the signed-in app mounts,
 * then on focus, on reconnects and whenever a financial mutation invalidates
 * queries. That is what makes overdue recurring occurrences, budget thresholds
 * and bill reminders correct after the app was closed for days, with no
 * background worker and no dependency on a tab staying open.
 */

import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-context'
import { invalidateFinancialData } from '@/lib/invalidate'
import { queryKeys } from '@/lib/query-client'
import { processDueRecurring } from '@/features/recurring/processor'
import { runBudgetAlertCheck } from '@/features/alerts/use-budget-alerts'
import { runBillReminderCheck } from '@/features/bills/run-reminders'

export function PlanningRunner() {
  const { user } = useAuth()
  const client = useQueryClient()
  const running = useRef(false)

  useEffect(() => {
    if (!user) return
    const userId = user.id
    let cancelled = false

    const tick = async () => {
      if (running.current) return
      running.current = true
      try {
        const result = await processDueRecurring(userId)
        if (result.created > 0 && !cancelled) {
          invalidateFinancialData(client)
          void client.invalidateQueries({ queryKey: queryKeys.recurring })
        }
        if (cancelled) return
        await runBudgetAlertCheck(userId)
        if (cancelled) return
        await runBillReminderCheck(userId)
      } catch {
        // Offline reads are best effort; the next trigger retries.
      } finally {
        running.current = false
      }
    }

    const trigger = () => {
      if (document.visibilityState === 'hidden') return
      void tick()
    }

    void tick()

    window.addEventListener('focus', trigger)
    window.addEventListener('online', trigger)
    window.addEventListener('spendwise:financial-change', trigger)
    document.addEventListener('visibilitychange', trigger)

    return () => {
      cancelled = true
      window.removeEventListener('focus', trigger)
      window.removeEventListener('online', trigger)
      window.removeEventListener('spendwise:financial-change', trigger)
      document.removeEventListener('visibilitychange', trigger)
    }
  }, [user, client])

  return null
}
