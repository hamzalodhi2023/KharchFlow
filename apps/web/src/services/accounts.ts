import type { Account, AccountBalance, AccountInput } from '@spendwise/shared'
import type { Database } from '@/types/database.types'
import { supabase } from '@/lib/supabase'
import { putRow, readSnapshot } from '@/offline/db'
import {
  isMissingFunctionError,
  isNetworkError,
  isOffline,
  newId,
  nowIso,
  queueRpc,
  runDelete,
  runInsert,
  runRead,
  runUpdate,
} from '@/offline/api'
import {
  localAccountBalances,
  localAccounts,
} from '@/offline/local'
import { requireUserId } from './session'

interface AccountBalanceRow {
  account_id: string
  user_id: string
  name: string
  account_type: AccountBalance['account_type']
  currency: string
  opening_balance: number
  opening_date?: string | null
  current_balance: number | null
  income_total: number | null
  expense_total: number | null
  transfer_in_total: number | null
  transfer_out_total: number | null
  transaction_count: number | null
  created_at: string
  updated_at: string
}

/**
 * `opening_date` arrives with migration 008. Deployments that have not applied
 * it yet still work: the write is retried without the column and the form warns
 * that the date is not being stored. The flag is resolved once per session.
 */
let openingDateColumn: boolean | null = null

function isMissingOpeningDateColumn(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const value = error as { code?: string; message?: string; details?: string }
  if (value.code === 'PGRST204' || value.code === '42703') return true
  return /opening_date/i.test(`${value.message ?? ''} ${value.details ?? ''}`)
}

/** False only after the database has explicitly rejected the column. */
export function isOpeningDateStored(): boolean {
  return openingDateColumn !== false
}

function toBalance(row: AccountBalanceRow): AccountBalance {
  return {
    account_id: row.account_id,
    user_id: row.user_id,
    name: row.name,
    account_type: row.account_type,
    currency: row.currency,
    opening_balance: row.opening_balance,
    // Older deployments have no column; the creation date is the best available
    // record of when the account started.
    opening_date: row.opening_date ?? row.created_at.slice(0, 10),
    current_balance: row.current_balance ?? 0,
    income_total: row.income_total ?? 0,
    expense_total: row.expense_total ?? 0,
    transfer_in_total: row.transfer_in_total ?? 0,
    transfer_out_total: row.transfer_out_total ?? 0,
    transaction_count: row.transaction_count ?? 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

/** Mirror the balance view's account columns so offline reads have accounts. */
async function mirrorBalances(userId: string, rows: AccountBalance[]): Promise<void> {
  for (const row of rows) {
    const account: Account = {
      id: row.account_id,
      user_id: row.user_id,
      name: row.name,
      account_type: row.account_type,
      opening_balance: row.opening_balance,
      opening_date: row.opening_date,
      currency: row.currency,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }
    await putRow(userId, 'accounts', account)
  }
}

/**
 * Balances come from the `account_balances` view online, and from the same rules
 * applied to the local mirror offline. The view applies the opening balance plus
 * every movement dated on or after the opening date, including both sides of
 * transfers — opening balances are never counted as income.
 */
export async function fetchAccountBalances(): Promise<AccountBalance[]> {
  const userId = await requireUserId()
  return runRead(
    async () => {
      const { data, error } = await supabase
        .from('account_balances')
        .select('*')
        .order('name', { ascending: true })
      if (error) throw error
      return ((data ?? []) as AccountBalanceRow[]).map(toBalance)
    },
    () => localAccountBalances(userId),
    (rows) => mirrorBalances(userId, rows),
  )
}

export async function fetchAccounts(): Promise<Account[]> {
  const userId = await requireUserId()
  return runRead(
    async () => {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .order('opening_date', { ascending: true })
      if (error) throw error
      return (data ?? []) as Account[]
    },
    () => localAccounts(userId),
  )
}

export async function createAccount(input: AccountInput): Promise<Account> {
  const userId = await requireUserId()
  const base = {
    user_id: userId,
    name: input.name.trim(),
    account_type: input.account_type,
    opening_balance: input.opening_balance,
    currency: input.currency,
  }

  const attempt = (includeOpeningDate: boolean) => {
    const payload: Database['public']['Tables']['accounts']['Insert'] = includeOpeningDate
      ? { ...base, opening_date: input.opening_date }
      : base
    return supabase.from('accounts').insert(payload).select('*').single()
  }

  const timestamp = nowIso()
  const localRow: Account = {
    id: newId(),
    user_id: userId,
    name: base.name,
    account_type: base.account_type,
    opening_balance: base.opening_balance,
    opening_date: input.opening_date,
    currency: base.currency,
    created_at: timestamp,
    updated_at: timestamp,
  }

  return runInsert<Account>({
    userId,
    table: 'accounts',
    row: localRow,
    server: async () => {
      let { data, error } = await attempt(isOpeningDateStored())

      if (error && isOpeningDateStored() && isMissingOpeningDateColumn(error)) {
        openingDateColumn = false
        ;({ data, error } = await attempt(false))
      } else if (!error) {
        openingDateColumn = true
      }

      if (error) throw error
      return data as Account
    },
  })
}

export async function updateAccount(id: string, input: AccountInput): Promise<Account> {
  const userId = await requireUserId()
  // user_id is intentionally not writable: ownership never moves between users.
  const base = {
    name: input.name.trim(),
    account_type: input.account_type,
    opening_balance: input.opening_balance,
    currency: input.currency,
  }

  const attempt = (includeOpeningDate: boolean) => {
    const payload: Database['public']['Tables']['accounts']['Update'] = includeOpeningDate
      ? { ...base, opening_date: input.opening_date }
      : base
    return supabase.from('accounts').update(payload).eq('id', id).select('*').single()
  }

  return runUpdate<Account>({
    userId,
    table: 'accounts',
    id,
    patch: { ...base, opening_date: input.opening_date },
    server: async () => {
      let { data, error } = await attempt(isOpeningDateStored())

      if (error && isOpeningDateStored() && isMissingOpeningDateColumn(error)) {
        openingDateColumn = false
        ;({ data, error } = await attempt(false))
      } else if (!error) {
        openingDateColumn = true
      }

      if (error) throw error
      return data as Account
    },
  })
}

/**
 * Plain delete. Kept for callers that already removed the transactions; the
 * accounts page uses `deleteAccountWithData` so the work is atomic.
 */
export async function deleteAccount(id: string): Promise<void> {
  const userId = await requireUserId()
  return runDelete({
    userId,
    table: 'accounts',
    id,
    server: async () => {
      const { error } = await supabase.from('accounts').delete().eq('id', id)
      if (error) throw error
    },
  })
}

export async function countAccountTransactions(id: string): Promise<number> {
  const userId = await requireUserId()
  if (isOffline()) {
    const snapshot = await readSnapshot(userId)
    return snapshot.transactions.filter(
      (row) => row.account_id === id || row.transfer_account_id === id,
    ).length
  }
  const { count, error } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .or(`account_id.eq.${id},transfer_account_id.eq.${id}`)
  if (error) throw error
  return count ?? 0
}

export type AccountDeleteMode = 'delete-transactions' | 'move-transactions'

export interface DeleteAccountResult {
  deleted_transactions: number
  moved_transactions: number
  /** True when the change is still queued for upload. */
  queued: boolean
}

/**
 * Delete an account and its linked rows in one database function, so no
 * half-deleted state (orphan transactions or a broken balance) can exist.
 *
 * `move-transactions` moves income/expense rows to another account and removes
 * transfers that involve the deleted account (a transfer cannot exist without
 * both sides). `delete-transactions` removes every linked row.
 *
 * Requires migration 009. Until it is applied the database rejects the call, and
 * the UI reports that instead of deleting anything partially.
 */
export async function deleteAccountWithData(params: {
  id: string
  mode: AccountDeleteMode
  moveToAccountId?: string | null
}): Promise<DeleteAccountResult> {
  const userId = await requireUserId()
  const moveTo = params.mode === 'move-transactions' ? (params.moveToAccountId ?? null) : null
  if (params.mode === 'move-transactions' && !moveTo) {
    throw new Error('Choose the account that should keep the transactions.')
  }

  const snapshot = await readSnapshot(userId)
  const linked = snapshot.transactions.filter(
    (row) => row.account_id === params.id || row.transfer_account_id === params.id,
  )
  const transfers = linked.filter((row) => row.type === 'transfer')
  const movable = linked.filter((row) => row.type !== 'transfer')
  const offlinePlan =
    params.mode === 'move-transactions'
      ? { deleted: transfers.length, moved: movable.length }
      : { deleted: linked.length, moved: 0 }

  const rpcArgs = {
    p_account_id: params.id,
    p_transfer_to_account_id: moveTo,
  }

  if (!isOffline()) {
    try {
      const { data, error } = await supabase.rpc(
        'delete_account_with_data' as never,
        rpcArgs as never,
      )
      if (error) throw error
      const row = (
        data as unknown as { deleted_transactions: number; moved_transactions: number }[] | null
      )?.[0]
      return {
        deleted_transactions: Number(row?.deleted_transactions ?? 0),
        moved_transactions: Number(row?.moved_transactions ?? 0),
        queued: false,
      }
    } catch (error) {
      if (isMissingFunctionError(error)) {
        throw new Error(
          'Deleting an account with its transactions needs database migration 009. Nothing was deleted.',
        )
      }
      if (!isOffline() && !isNetworkError(error)) throw error
      // otherwise fall through to the offline path
    }
  }

  // Apply locally so the UI is consistent offline, then replay the same atomic
  // function when the connection returns.
  const { deleteRow, putRow: putLocal } = await import('@/offline/db')
  for (const row of linked) {
    const next =
      params.mode === 'move-transactions' && row.type !== 'transfer'
        ? { ...row, account_id: moveTo!, updated_at: nowIso() }
        : null
    if (next) {
      await putLocal(userId, 'transactions', next)
    } else {
      await deleteRow(userId, 'transactions', row.id)
    }
  }
  await deleteRow(userId, 'accounts', params.id)

  await queueRpc({
    userId,
    rpcName: 'delete_account_with_data',
    payload: rpcArgs,
    rowId: params.id,
    server: async () => {
      const { error } = await supabase.rpc('delete_account_with_data' as never, rpcArgs as never)
      if (error) throw error
    },
  })

  return {
    deleted_transactions: offlinePlan.deleted,
    moved_transactions: offlinePlan.moved,
    queued: true,
  }
}
