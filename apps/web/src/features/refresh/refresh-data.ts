/** Genuine data refresh: upload queued work, pull from Supabase, refresh the UI. */

import type { QueryClient } from '@tanstack/react-query'
import { readSnapshot } from '@/offline/db'
import { getSyncStatus } from '@/offline/status'
import { syncNow } from '@/offline/sync'
import { isOffline } from '@/offline/errors'
import { pushNotification } from '@/features/notifications/store'
import { dataSignature } from './signature'

export type RefreshOutcome = 'updated' | 'unchanged' | 'offline' | 'error' | 'auth-required'

export interface RefreshResult {
  outcome: RefreshOutcome
  message: string
}

const OUTCOMES: Record<
  RefreshOutcome,
  { title: string; message: string; tone: 'success' | 'info' | 'warning' | 'error' }
> = {
  updated: {
    title: 'Data refreshed',
    message: 'Data updated successfully.',
    tone: 'success',
  },
  unchanged: {
    title: 'Already up to date',
    message: 'Your data is already up to date.',
    tone: 'info',
  },
  offline: {
    title: 'You are offline',
    message: "You're offline. Showing your saved data.",
    tone: 'warning',
  },
  error: {
    title: 'Refresh failed',
    message: 'Could not refresh your data. Check your connection and try again.',
    tone: 'error',
  },
  'auth-required': {
    title: 'Refresh failed',
    message: 'Your session expired. Sign in again to refresh your data.',
    tone: 'error',
  },
}

const inflight = new Map<string, Promise<RefreshResult>>()

/**
 * Refresh once per user at a time, so double taps cannot start two pulls.
 * Pending offline changes and tombstones are never touched: `syncNow` pushes
 * them before pulling, and the pull skips anything still queued.
 */
export function refreshData(userId: string, client: QueryClient): Promise<RefreshResult> {
  const existing = inflight.get(userId)
  if (existing) return existing

  const task = runRefresh(userId, client).finally(() => inflight.delete(userId))
  inflight.set(userId, task)
  return task
}

async function runRefresh(userId: string, client: QueryClient): Promise<RefreshResult> {
  if (isOffline()) {
    return finish('offline')
  }

  const before = dataSignature(await readSnapshot(userId))

  try {
    await syncNow(userId)
  } catch {
    // Reported through the sync status store below.
  }

  const status = getSyncStatus()
  if (status.phase === 'auth-required') return finish('auth-required')
  if (status.phase === 'error' || status.phase === 'offline') {
    return finish(status.phase === 'offline' ? 'offline' : 'error')
  }

  // Invalidation refetches every active query from the freshly pulled mirror,
  // so the whole app shows the new data without a second round of reads.
  await client.invalidateQueries()

  const after = dataSignature(await readSnapshot(userId))
  return finish(after === before ? 'unchanged' : 'updated')
}

function finish(outcome: RefreshOutcome): RefreshResult {
  const { title, message, tone } = OUTCOMES[outcome]
  pushNotification({ title, message, tone })
  return { outcome, message }
}
