/**
 * Reminder ledger and preferences.
 *
 * Reminder keys are deterministic (`bill:<id>:<due>:<kind>`), so the same cycle
 * can remind once even across reloads and tabs. The ledger is local: reminders
 * are device state, not financial records, and must work with no network.
 */

const LEDGER_PREFIX = 'spendwise:bill-reminders:v1:'
const PREFS_PREFIX = 'spendwise:bill-reminder-prefs:v1:'
const MAX_KEYS = 500

export interface BillReminderPreferences {
  enabled: boolean
  /** Browser notifications are opt-in and only offered when supported. */
  browserNotifications: boolean
}

export const DEFAULT_REMINDER_PREFERENCES: BillReminderPreferences = {
  enabled: true,
  browserNotifications: false,
}

function readJson(key: string): unknown {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage blocked: reminders still show inside the app for this tab.
  }
}

export function readReminderPreferences(userId: string): BillReminderPreferences {
  const stored = readJson(`${PREFS_PREFIX}${userId}`)
  if (!stored || typeof stored !== 'object') return { ...DEFAULT_REMINDER_PREFERENCES }
  const value = stored as Partial<BillReminderPreferences>
  return {
    enabled: value.enabled !== false,
    browserNotifications: value.browserNotifications === true,
  }
}

export function writeReminderPreferences(
  userId: string,
  preferences: BillReminderPreferences,
): void {
  writeJson(`${PREFS_PREFIX}${userId}`, preferences)
}

export function readRaisedReminderKeys(userId: string): string[] {
  const stored = readJson(`${LEDGER_PREFIX}${userId}`)
  return Array.isArray(stored) ? stored.filter((value): value is string => typeof value === 'string') : []
}

/** Keys that have not been raised yet; the returned list is also recorded. */
export function takeUnseenReminderKeys(userId: string, keys: readonly string[]): string[] {
  const seen = new Set(readRaisedReminderKeys(userId))
  const fresh = keys.filter((key) => !seen.has(key))
  if (fresh.length === 0) return []
  for (const key of fresh) seen.add(key)
  writeJson(`${LEDGER_PREFIX}${userId}`, [...seen].slice(-MAX_KEYS))
  return fresh
}

export function resetReminderLedger(userId: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(`${LEDGER_PREFIX}${userId}`)
  } catch {
    // Ignored.
  }
}
