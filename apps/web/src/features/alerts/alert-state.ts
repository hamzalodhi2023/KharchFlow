/**
 * Local ledger of alerts that have already been raised.
 *
 * Keys are deterministic (`budget:<id>:<period>:<threshold>`) and stored per
 * signed-in user in localStorage, so a reload, a second tab or a fresh sync can
 * never re-raise the same alert for the same period. The ledger is local on
 * purpose: it is notification state, not financial data, and it must keep
 * working with no network at all.
 */

import type { BudgetAlert } from '@spendwise/shared'

const STORAGE_PREFIX = 'spendwise:budget-alerts:v1:'
const MAX_KEYS = 500

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`
}

export function readSeenAlertKeys(userId: string): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((value): value is string => typeof value === 'string')
  } catch {
    // Storage blocked: the in-memory dedupe in the notification store still
    // prevents a duplicate while the tab is open.
    return []
  }
}

export function writeSeenAlertKeys(userId: string, keys: readonly string[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      storageKey(userId),
      JSON.stringify([...new Set(keys)].slice(-MAX_KEYS)),
    )
  } catch {
    // Nothing else to do; alerts simply rely on the notification keys.
  }
}

/**
 * Drop the keys that were already raised, then remember the new ones. Returns
 * only alerts that have not been seen for their period and threshold.
 */
export function takeUnseenAlerts(userId: string, alerts: readonly BudgetAlert[]): BudgetAlert[] {
  const seen = new Set(readSeenAlertKeys(userId))
  const fresh = alerts.filter((alert) => !seen.has(alert.key))
  if (fresh.length === 0) return []
  for (const alert of fresh) seen.add(alert.key)
  writeSeenAlertKeys(userId, [...seen])
  return fresh
}

/** Test-only helper; also used when a user clears their notifications. */
export function resetAlertLedger(userId: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(storageKey(userId))
  } catch {
    // Ignored.
  }
}
