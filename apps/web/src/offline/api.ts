/**
 * Offline-aware execution helpers.
 *
 * Every service call goes through one of three paths:
 *   - `runRead`  : server first, local mirror when the network is unavailable
 *   - `runWrite` : server first, or mirror + persistent outbox when offline
 *   - `runDelete`: same, with a tombstone so a later pull cannot resurrect a row
 *
 * A write is only reported as synced when Supabase accepted it. An offline write
 * returns immediately with the locally applied row and a queued operation.
 */

import { supabase } from '@/lib/supabase'
import {
  addOutboxOp,
  addTombstone,
  deleteRow,
  getAll,
  listOutbox,
  putRow,
  type OutboxOp,
  type TableName,
} from './db'
import { refreshCounts, syncNow } from './sync'
import type { ReplayableRpc } from './rpc'
import { getSyncStatus, updateSyncStatus } from './status'
import {
  errorMessage,
  isAuthError,
  isDuplicateError,
  isMissingFunctionError,
  isNetworkError,
  isOffline,
  newId,
  nowIso,
} from './errors'

export {
  errorMessage,
  isAuthError,
  isDuplicateError,
  isMissingFunctionError,
  isNetworkError,
  isOffline,
  newId,
  nowIso,
}

/**
 * Read from Supabase; fall back to the local mirror when the request fails for
 * transport reasons. `mirror` persists the server answer for later offline use.
 */
export async function runRead<T>(
  server: () => Promise<T>,
  local: () => Promise<T>,
  mirror?: (value: T) => Promise<void>,
): Promise<T> {
  if (isOffline()) return local()
  try {
    const value = await server()
    if (mirror) {
      try {
        await mirror(value)
      } catch {
        // A mirror failure must never break a successful online read.
      }
    }
    return value
  } catch (error) {
    if (!isNetworkError(error)) throw error
    updateSyncStatus({ phase: 'offline', error: null })
    return local()
  }
}

async function enqueue(userId: string, op: Omit<OutboxOp, 'seq'>): Promise<void> {
  await addOutboxOp(userId, op)
  updateSyncStatus({ phase: isOffline() ? 'offline' : getSyncStatus().phase })
  await refreshCounts(userId)
}

/**
 * Insert a row. Online, the server assigns the row; offline (or on transport
 * failure) the caller's row is written locally and queued with the same id, so a
 * retry can never create a duplicate.
 */
export async function runInsert<T extends { id: string }>(params: {
  userId: string
  table: TableName
  row: T
  server: () => Promise<T>
  select?: string
}): Promise<T> {
  const { userId, table, row, server } = params

  if (!isOffline()) {
    try {
      const saved = await server()
      await putRow(userId, table, saved as T & { id: string })
      if (getSyncStatus().pending > 0) void syncNow(userId)
      return saved
    } catch (error) {
      if (!isNetworkError(error)) throw error
    }
  }

  await putRow(userId, table, row)
  await enqueue(userId, {
    id: newId(),
    userId,
    table,
    kind: 'insert',
    rowId: row.id,
    payload: row as unknown as Record<string, unknown>,
    createdAt: nowIso(),
    attempts: 0,
    status: 'pending',
  })
  // Try immediately in case the failure was a single dropped request.
  if (!isOffline()) void syncNow(userId)
  return row
}

/** Update a row using a partial patch; the local mirror keeps the merged row. */
export async function runUpdate<T extends { id: string }>(params: {
  userId: string
  table: TableName
  id: string
  patch: Record<string, unknown>
  server: () => Promise<T>
}): Promise<T> {
  const { userId, table, id, patch, server } = params

  if (!isOffline()) {
    try {
      const saved = await server()
      await putRow(userId, table, saved as T & { id: string })
      if (getSyncStatus().pending > 0) void syncNow(userId)
      return saved
    } catch (error) {
      if (!isNetworkError(error)) throw error
    }
  }

  const existing = (await getAll<Record<string, unknown>>(userId, table)).find((row) => row.id === id)
  if (!existing) throw new Error('This record is not available offline yet. Reconnect and try again.')
  const merged = { ...existing, ...patch, id, updated_at: nowIso() }
  await putRow(userId, table, merged as unknown as T & { id: string })
  await enqueue(userId, {
    id: newId(),
    userId,
    table,
    kind: 'update',
    rowId: id,
    payload: { ...patch, updated_at: merged.updated_at },
    createdAt: nowIso(),
    attempts: 0,
    status: 'pending',
  })
  if (!isOffline()) void syncNow(userId)
  return merged as unknown as T
}

export async function runDelete(params: {
  userId: string
  table: TableName
  id: string
  server: () => Promise<void>
}): Promise<void> {
  const { userId, table, id, server } = params

  if (!isOffline()) {
    try {
      await server()
      await deleteRow(userId, table, id)
      await addTombstone(userId, table, id)
      if (getSyncStatus().pending > 0) void syncNow(userId)
      return
    } catch (error) {
      if (!isNetworkError(error)) throw error
    }
  }

  await deleteRow(userId, table, id)
  await addTombstone(userId, table, id)
  await enqueue(userId, {
    id: newId(),
    userId,
    table,
    kind: 'delete',
    rowId: id,
    payload: null,
    createdAt: nowIso(),
    attempts: 0,
    status: 'pending',
  })
  if (!isOffline()) void syncNow(userId)
}

/** Record a server-side RPC for later replay (used by atomic deletes). */
export async function queueRpc(params: {
  userId: string
  rpcName: ReplayableRpc
  payload: Record<string, unknown>
  rowId: string
  server: () => Promise<void>
}): Promise<void> {
  const { userId, rpcName, payload, rowId, server } = params

  if (!isOffline()) {
    try {
      await server()
      return
    } catch (error) {
      if (!isNetworkError(error)) throw error
    }
  }

  await enqueue(userId, {
    id: newId(),
    userId,
    table: 'rpc',
    kind: 'rpc',
    rowId,
    payload,
    rpcName,
    createdAt: nowIso(),
    attempts: 0,
    status: 'pending',
  })
  if (!isOffline()) void syncNow(userId)
}

export async function localPendingCount(userId: string): Promise<number> {
  const ops = await listOutbox(userId)
  return ops.filter((op) => op.status === 'pending').length
}

export { supabase }
