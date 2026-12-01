/**
 * Bill reminder catch-up.
 *
 * Runs when the app starts, regains focus or reconnects. Each reminder has a
 * deterministic key (`bill:<id>:<due>:<kind>`) that is recorded in a local
 * ledger, so the same cycle reminds exactly once — across reloads and tabs —
 * while the next cycle gets a new key.
 *
 * Browser notifications are opt-in and only shown while the app is open; the
 * in-app notification centre always receives the reminder.
 */

import { pushNotification } from '@/features/notifications/store'
import { showBrowserNotification } from '@/features/planning/browser-notifications'
import { localBillPayments, localBills } from '@/offline/local'
import { dueBillReminders, withBillStatus } from './bill-status'
import { readReminderPreferences, takeUnseenReminderKeys } from './reminder-state'

export async function runBillReminderCheck(userId: string): Promise<number> {
  const preferences = readReminderPreferences(userId)
  if (!preferences.enabled) return 0

  const [bills, payments] = await Promise.all([
    localBills(userId),
    localBillPayments(userId),
  ])
  const rows = bills.map((bill) => withBillStatus(bill, payments))
  const reminders = dueBillReminders(rows)
  if (reminders.length === 0) return 0

  const fresh = new Set(takeUnseenReminderKeys(userId, reminders.map((item) => item.key)))
  let raised = 0

  for (const reminder of reminders) {
    if (!fresh.has(reminder.key)) continue
    const title = reminder.kind === 'overdue' ? 'Bill overdue' : 'Bill due soon'
    const body =
      reminder.kind === 'overdue'
        ? `${reminder.name} was due on ${reminder.dueDate}.`
        : `${reminder.name} is due on ${reminder.dueDate}.`

    pushNotification({
      key: reminder.key,
      tone: reminder.kind === 'overdue' ? 'warning' : 'info',
      title,
      message: body,
    })
    if (preferences.browserNotifications) {
      showBrowserNotification(title, body, reminder.key)
    }
    raised += 1
  }

  return raised
}
