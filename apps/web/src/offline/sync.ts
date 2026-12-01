/**
 * Synchronisation engine.
 *
 * Two directions, one honest state:
 *   push the persistent outbox to Supabase, oldest first
 *   pull every row back into the per-user IndexedDB mirror
 *
 * Safety rules:
 *   - an insert keeps its client-generated id, so a retry is idempotent
 *     (a duplicate-key response means the row already exists and is treated
 *     as success)
 *   - pull never overwrites a row with a pending operation or a tombstone
 *   - failed operations stay in the outbox and are reported, never dropped
 *   - expired sessions stop the queue and ask the user to sign in again
 */

import type {
  Account,
  Bill,
  BillPayment,
  Budget,
  Category,
  RecurringTransaction,
  SavingsContribution,
  SavingsGoal,
  Transaction,
} from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import {
  clearTombstone,
  listOutbox,
  putRows,
  readMeta,
  readTombstones,
  removeOutboxOp,
  updateOutboxOp,
  writeMeta,
  type OutboxOp,
  type TableName,
} from './db'
import {
  errorMessage,
  isAuthError,
  isDuplicateError,
  isMissingFunctionError,
  isNetworkError,
  isOffline,
} from './errors'
import { getSyncStatus, updateSyncStatus } from './status'
import { replayRpc } from './rpc'

const PAGE_SIZE = 1000
const inflight = new Map<string, Promise<void>>()

export async function refreshCounts(userId: string): Promise<void> {
  const ops = await listOutbox(userId)
  updateSyncStatus({
    pending: ops.filter((op) => op.status === 'pending').length,
    failed: ops.filter((op) => op.status === 'failed').length,
  })
}

async function applyOperation(op: OutboxOp): Promise<void> {
  if (op.table === 'rpc') {
    await replayRpc(op.rpcName ?? '', op.payload)
    return
  }

  // A queued row is plain JSON, so its shape cannot be re-derived from the
  // generated table types here. The cast below is confined to these two lines:
  // the row was produced by a fully typed call site, it is replayed with the
  // caller's own JWT under RLS, and Postgres re-checks every column and CHECK
  // constraint before anything is written.
  const table = op.table

  if (op.kind === 'insert') {
    const { error } = await supabase.from(table).insert(op.payload as never)
    if (error && !isDuplicateError(error)) throw error
    return
  }

  if (op.kind === 'update') {
    const { error } = await supabase
      .from(table)
      .update((op.payload ?? {}) as never)
      .eq('id', op.rowId)
    if (error) throw error
    return
  }

  const { error } = await supabase.from(table).delete().eq('id', op.rowId)
  if (error) throw error
}

/**
 * Push queued operations. Returns when everything that can be applied has been;
 * network/auth problems stop the loop so nothing is ever dropped.
 */
export async function flushOutbox(userId: string): Promise<void> {
  if (isOffline()) return

  const ops = await listOutbox(userId)
  for (const op of ops) {
    if (op.status === 'failed') continue
    try {
      await applyOperation(op)
      await removeOutboxOp(userId, op.seq)
      if (op.kind === 'delete' && op.table !== 'rpc') {
        await clearTombstone(userId, op.table, op.rowId)
      }
    } catch (error) {
      if (isNetworkError(error)) {
        updateSyncStatus({ phase: 'offline', error: null })
        return
      }
      if (isAuthError(error)) {
        updateSyncStatus({
          phase: 'auth-required',
          error: 'Your session expired. Sign in again to upload saved changes.',
        })
        return
      }
      if (isMissingFunctionError(error)) {
        await updateOutboxOp(userId, {
          ...op,
          status: 'failed',
          attempts: op.attempts + 1,
          lastError: 'The database function for this action is not installed yet (migration 009).',
        })
        continue
      }

      await updateOutboxOp(userId, {
        ...op,
        status: 'failed',
        attempts: op.attempts + 1,
        lastError: errorMessage(error),
      })
    }
  }
}

/** A table whose migration has not been applied yet must not break a full sync. */
const MISSING_TABLE_CODES = new Set(['42P01', 'PGRST205'])

async function fetchAllPagesOptional<T>(table: TableName): Promise<T[]> {
  try {
    return await fetchAllPages<T>(table)
  } catch (error) {
    const value = error as { code?: string; message?: string } | null
    if (value?.code && MISSING_TABLE_CODES.has(value.code)) return []
    if (/relation .* does not exist|could not find the table/i.test(value?.message ?? '')) {
      return []
    }
    throw error
  }
}

async function fetchAllPages<T>(table: TableName, select = '*'): Promise<T[]> {
  const rows: T[] = []
  for (let offset = 0; offset < 50_000; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select(select)
      .order('created_at', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)
    if (error) throw error
    const page = (data ?? []) as T[]
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
  }
  return rows
}

/**
 * Replace the mirror with the server's copy, except for rows that are still
 * queued locally or were deleted locally but not yet confirmed.
 */
export async function pullAll(userId: string): Promise<void> {
  const [
    accounts,
    categories,
    transactions,
    budgets,
    recurring,
    goals,
    contributions,
    bills,
    payments,
    tombstones,
    outbox,
  ] = await Promise.all([
    fetchAllPages<Account>('accounts'),
    fetchAllPages<Category>('categories'),
    fetchAllPages<Transaction>('transactions'),
    fetchAllPages<Budget>('budgets'),
    // Optional: an environment without migration 011 still syncs its core data.
    fetchAllPagesOptional<RecurringTransaction>('recurring_transactions'),
    fetchAllPagesOptional<SavingsGoal>('savings_goals'),
    fetchAllPagesOptional<SavingsContribution>('savings_contributions'),
    fetchAllPagesOptional<Bill>('bills'),
    fetchAllPagesOptional<BillPayment>('bill_payments'),
    readTombstones(userId),
    listOutbox(userId),
  ])

  const pending = new Set(outbox.map((op) => `${op.table}:${op.rowId}`))

  const keep = <T extends { id: string }>(table: TableName, rows: T[]): T[] =>
    rows.filter((row) => !tombstones[table][row.id] && !pending.has(`${table}:${row.id}`))

  await putRows(userId, 'accounts', keep('accounts', accounts))
  await putRows(userId, 'categories', keep('categories', categories))
  await putRows(userId, 'transactions', keep('transactions', transactions))
  await putRows(userId, 'budgets', keep('budgets', budgets))
  await putRows(userId, 'recurring_transactions', keep('recurring_transactions', recurring))
  await putRows(userId, 'savings_goals', keep('savings_goals', goals))
  await putRows(userId, 'savings_contributions', keep('savings_contributions', contributions))
  await putRows(userId, 'bills', keep('bills', bills))
  await putRows(userId, 'bill_payments', keep('bill_payments', payments))
}

async function runSync(userId: string): Promise<void> {
  if (isOffline()) {
    await refreshCounts(userId)
    updateSyncStatus({ phase: 'offline', error: null, online: false })
    return
  }

  updateSyncStatus({ phase: 'syncing', error: null, online: true })
  try {
    await flushOutbox(userId)
    if (getSyncStatus().phase === 'auth-required') return
    await pullAll(userId)
    const at = new Date().toISOString()
    await writeMeta(userId, 'lastSyncAt', at)
    updateSyncStatus({ phase: 'idle', lastSyncedAt: at, error: null, online: true })
  } catch (error) {
    if (isNetworkError(error)) {
      updateSyncStatus({ phase: 'offline', error: null, online: false })
    } else if (isAuthError(error)) {
      updateSyncStatus({
        phase: 'auth-required',
        error: 'Your session expired. Sign in again to sync.',
      })
    } else {
      updateSyncStatus({ phase: 'error', error: errorMessage(error) })
    }
  } finally {
    await refreshCounts(userId)
  }
}

/** Sync once per user at a time; concurrent callers share the same run. */
export function syncNow(userId: string): Promise<void> {
  const existing = inflight.get(userId)
  if (existing) return existing
  const task = runSync(userId).finally(() => inflight.delete(userId))
  inflight.set(userId, task)
  return task
}

/**
 * Called when the app starts or the signed-in user changes: restore the local
 * sync status, then run one full sync (push the outbox, pull the server copy)
 * so offline reads work without waiting for the first user interaction.
 */
export async function hydrateMirror(userId: string): Promise<void> {
  updateSyncStatus({ online: !isOffline() })
  const lastSyncAt = await readMeta<string>(userId, 'lastSyncAt')
  if (lastSyncAt) updateSyncStatus({ lastSyncedAt: lastSyncAt })
  await refreshCounts(userId)

  if (isOffline()) {
    updateSyncStatus({ phase: 'offline' })
    return
  }

  // One pass is enough: `runSync` always flushes the outbox and then pulls,
  // whether or not this device has ever pulled before.
  await syncNow(userId)
}

/**
 * Called before sign-out. Uploads what it can, then reports what is still saved
 * on this device. Local data is never deleted during sign-out — the per-user
 * database stays for the next sign-in.
 */
export async function prepareSignOut(userId: string | null | undefined): Promise<number> {
  if (!userId) return 0
  if (!isOffline()) {
    try {
      await syncNow(userId)
    } catch {
      // Reported through the status store.
    }
  }
  const ops = await listOutbox(userId)
  return ops.filter((op) => op.status === 'pending' || op.status === 'failed').length
}
