/**
 * Per-user IndexedDB store.
 *
 * One database per authenticated user (`spendwise-v1-<userId>`), so two people
 * sharing a device can never read each other's local rows. Nothing here is a
 * security boundary — Supabase Auth + RLS still protect the server — the local
 * copy exists so the app keeps working offline.
 *
 * Stores
 *   accounts / transactions / budgets / categories : server-shaped rows
 *   profiles : the signed-in user's profile, so Settings renders offline
 *   recurring_transactions / savings_goals / savings_contributions :
 *   bills / bill_payments : the same server-shaped rows for the four
 *   planning features, so every one of them can be created, edited and read
 *   offline and then replayed through the same outbox
 *   outbox : ordered, persisted operations waiting for the network
 *   meta   : tombstones, last sync time, hydration marker
 */

import type {
  Account,
  Bill,
  BillPayment,
  Budget,
  Category,
  Profile,
  RecurringTransaction,
  SavingsContribution,
  SavingsGoal,
  Transaction,
} from '@spendwise/shared'

export type TableName =
  | 'accounts'
  | 'transactions'
  | 'budgets'
  | 'categories'
  | 'profiles'
  | 'recurring_transactions'
  | 'savings_goals'
  | 'savings_contributions'
  | 'bills'
  | 'bill_payments'
export type OutboxTable = TableName | 'rpc'

export interface OutboxOp {
  seq?: number
  /** Stable operation id; reused across retries so a retry is idempotent. */
  id: string
  userId: string
  table: OutboxTable
  kind: 'insert' | 'update' | 'delete' | 'rpc'
  rowId: string
  payload: Record<string, unknown> | null
  rpcName?: string
  createdAt: string
  attempts: number
  status: 'pending' | 'failed'
  lastError?: string
}

export type Tombstones = Record<TableName, Record<string, string>>

export interface OfflineSnapshot {
  accounts: Account[]
  transactions: Transaction[]
  budgets: Budget[]
  categories: Category[]
  recurringTransactions: RecurringTransaction[]
  savingsGoals: SavingsGoal[]
  savingsContributions: SavingsContribution[]
  bills: Bill[]
  billPayments: BillPayment[]
  tombstones: Tombstones
}

/** v2 adds the planning stores and the cached profile; v1 data is kept. */
const DB_VERSION = 2
const STORES = [
  'accounts',
  'transactions',
  'budgets',
  'categories',
  'profiles',
  'recurring_transactions',
  'savings_goals',
  'savings_contributions',
  'bills',
  'bill_payments',
  'outbox',
  'meta',
] as const

const connections = new Map<string, Promise<IDBDatabase>>()

export function databaseName(userId: string): string {
  return `spendwise-v1-${userId}`
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export function openDatabase(userId: string): Promise<IDBDatabase> {
  const cached = connections.get(userId)
  if (cached) return cached

  const opened = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser does not provide IndexedDB, so offline data cannot be kept.'))
      return
    }
    const request = indexedDB.open(databaseName(userId), DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, {
            keyPath: store === 'meta' ? 'key' : store === 'outbox' ? 'seq' : 'id',
            autoIncrement: store === 'outbox',
          })
        }
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open the offline database'))
  })

  connections.set(userId, opened)
  opened.catch(() => connections.delete(userId))
  return opened
}

/** Close every cached connection (used by tests and on account switch). */
export async function closeAllDatabases(): Promise<void> {
  for (const [, database] of connections) {
    try {
      ;(await database).close()
    } catch {
      // ignore
    }
  }
  connections.clear()
}

async function withStore<T>(
  userId: string,
  store: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openDatabase(userId)
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(store, mode)
    const objectStore = transaction.objectStore(store)
    let result: T
    let settled = false

    run(objectStore).then(
      (value) => {
        result = value
        if (settled) resolve(result)
      },
      (error) => {
        settled = true
        reject(error)
      },
    )

    transaction.oncomplete = () => {
      settled = true
      resolve(result)
    }
    transaction.onerror = () => {
      if (settled) return
      settled = true
      reject(transaction.error ?? new Error('IndexedDB transaction failed'))
    }
    transaction.onabort = () => {
      if (settled) return
      settled = true
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'))
    }
  })
}

export async function getAll<T>(userId: string, table: TableName): Promise<T[]> {
  return withStore(userId, table, 'readonly', (store) => requestToPromise(store.getAll() as IDBRequest<T[]>))
}

export async function putRow<T extends { id: string }>(userId: string, table: TableName, row: T): Promise<void> {
  await withStore(userId, table, 'readwrite', (store) => requestToPromise(store.put(row)))
}

export async function putRows<T extends { id: string }>(
  userId: string,
  table: TableName,
  rows: T[],
): Promise<void> {
  if (rows.length === 0) return
  await withStore(userId, table, 'readwrite', async (store) => {
    for (const row of rows) store.put(row)
    return undefined
  })
}

export async function deleteRow(userId: string, table: TableName, id: string): Promise<void> {
  await withStore(userId, table, 'readwrite', (store) => requestToPromise(store.delete(id)))
}

export async function clearTable(userId: string, table: TableName): Promise<void> {
  await withStore(userId, table, 'readwrite', (store) => requestToPromise(store.clear()))
}

export async function readMeta<T>(userId: string, key: string): Promise<T | null> {
  const row = await withStore<{ key: string; value: T } | undefined>(
    userId,
    'meta',
    'readonly',
    (store) => requestToPromise(store.get(key) as IDBRequest<{ key: string; value: T } | undefined>),
  )
  return row ? row.value : null
}

export async function writeMeta<T>(userId: string, key: string, value: T): Promise<void> {
  await withStore(userId, 'meta', 'readwrite', (store) =>
    requestToPromise(store.put({ key, value })),
  )
}

const EMPTY_TOMBSTONES: Tombstones = {
  accounts: {},
  transactions: {},
  budgets: {},
  categories: {},
  profiles: {},
  recurring_transactions: {},
  savings_goals: {},
  savings_contributions: {},
  bills: {},
  bill_payments: {},
}

export async function readTombstones(userId: string): Promise<Tombstones> {
  const stored = await readMeta<Tombstones>(userId, 'tombstones')
  return stored ?? { ...EMPTY_TOMBSTONES }
}

export async function addTombstone(userId: string, table: TableName, id: string): Promise<void> {
  const current = await readTombstones(userId)
  current[table] = { ...current[table], [id]: new Date().toISOString() }
  await writeMeta(userId, 'tombstones', current)
}

export async function clearTombstone(userId: string, table: TableName, id: string): Promise<void> {
  const current = await readTombstones(userId)
  if (!current[table][id]) return
  const next = { ...current[table] }
  delete next[id]
  await writeMeta(userId, 'tombstones', { ...current, [table]: next })
}

export async function readSnapshot(userId: string): Promise<OfflineSnapshot> {
  const [
    accounts,
    transactions,
    budgets,
    categories,
    recurringTransactions,
    savingsGoals,
    savingsContributions,
    bills,
    billPayments,
    tombstones,
  ] = await Promise.all([
    getAll<Account>(userId, 'accounts'),
    getAll<Transaction>(userId, 'transactions'),
    getAll<Budget>(userId, 'budgets'),
    getAll<Category>(userId, 'categories'),
    getAll<RecurringTransaction>(userId, 'recurring_transactions'),
    getAll<SavingsGoal>(userId, 'savings_goals'),
    getAll<SavingsContribution>(userId, 'savings_contributions'),
    getAll<Bill>(userId, 'bills'),
    getAll<BillPayment>(userId, 'bill_payments'),
    readTombstones(userId),
  ])
  return {
    accounts,
    transactions,
    budgets,
    categories,
    recurringTransactions,
    savingsGoals,
    savingsContributions,
    bills,
    billPayments,
    tombstones,
  }
}

/** The cached profile is kept in the meta store so Settings never needs the network. */
export async function readCachedProfile(userId: string): Promise<Profile | null> {
  return readMeta<Profile>(userId, 'profile')
}

export async function writeCachedProfile(userId: string, profile: Profile): Promise<void> {
  await writeMeta(userId, 'profile', profile)
}

export async function addOutboxOp(userId: string, op: Omit<OutboxOp, 'seq'>): Promise<void> {
  await withStore(userId, 'outbox', 'readwrite', (store) => requestToPromise(store.add(op)))
}

export async function listOutbox(userId: string): Promise<OutboxOp[]> {
  const rows = await withStore<OutboxOp[]>(userId, 'outbox', 'readonly', (store) =>
    requestToPromise(store.getAll() as IDBRequest<OutboxOp[]>),
  )
  return rows.sort((left, right) => (left.seq ?? 0) - (right.seq ?? 0))
}

export async function updateOutboxOp(userId: string, op: OutboxOp): Promise<void> {
  await withStore(userId, 'outbox', 'readwrite', (store) => requestToPromise(store.put(op)))
}

export async function removeOutboxOp(userId: string, seq: number | undefined): Promise<void> {
  if (seq === undefined) return
  await withStore(userId, 'outbox', 'readwrite', (store) => requestToPromise(store.delete(seq)))
}
