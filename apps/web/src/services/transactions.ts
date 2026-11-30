import type {
  Transaction,
  TransactionFilterInput,
  TransactionInput,
  TransactionWithRelations,
} from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { putRows } from '@/offline/db'
import { newId, nowIso, runDelete, runInsert, runRead, runUpdate } from '@/offline/api'
import {
  localRecentTransactions,
  localTransaction,
  localTransactions,
} from '@/offline/local'
import { optionalText, requireUserId } from './session'

/**
 * Account relationships must be named explicitly: `account_id` participates in
 * two foreign keys (accounts and the account_balances view), so PostgREST needs
 * the constraint hint to embed the right rows.
 */
export const TRANSACTION_SELECT =
  'id,user_id,account_id,transfer_account_id,category_id,title,amount,type,description,' +
  'payment_method,transaction_date,notes,created_at,updated_at,' +
  'category:categories(id,name,color,icon),' +
  'account:accounts!transactions_account_id_fkey(id,name,account_type),' +
  'transfer_account:accounts!transactions_transfer_account_id_fkey(id,name,account_type)'

export interface TransactionListResult {
  rows: TransactionWithRelations[]
  total: number
}

/** PostgREST splits `or` filters on commas, so strip the syntax characters. */
function sanitizeSearchTerm(term: string): string {
  return term.replace(/[%,()*]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Keep only the base columns in the mirror; relations are derived locally. */
function baseRows(rows: TransactionWithRelations[]): Transaction[] {
  return rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    account_id: row.account_id,
    transfer_account_id: row.transfer_account_id,
    category_id: row.category_id,
    title: row.title,
    amount: row.amount,
    type: row.type,
    description: row.description,
    payment_method: row.payment_method,
    transaction_date: row.transaction_date,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }))
}

export async function fetchTransactions(
  filters: TransactionFilterInput,
): Promise<TransactionListResult> {
  let query = supabase.from('transactions').select(TRANSACTION_SELECT, { count: 'exact' })

  if (filters.type !== 'all') query = query.eq('type', filters.type)
  if (filters.account_id) {
    query = query.or(`account_id.eq.${filters.account_id},transfer_account_id.eq.${filters.account_id}`)
  }
  if (filters.category_id) query = query.eq('category_id', filters.category_id)
  if (filters.date_from) query = query.gte('transaction_date', filters.date_from)
  if (filters.date_to) query = query.lte('transaction_date', filters.date_to)

  const search = sanitizeSearchTerm(filters.search ?? '')
  if (search) {
    query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%,notes.ilike.%${search}%`)
  }

  const ascending = filters.sort_dir === 'asc'
  query = query
    .order(filters.sort_by, { ascending })
    // A stable tiebreaker keeps pagination from repeating or skipping rows.
    .order('created_at', { ascending })
    .order('id', { ascending })

  const from = (filters.page - 1) * filters.page_size
  query = query.range(from, from + filters.page_size - 1)

  const userId = await requireUserId()

  return runRead(
    async () => {
      const { data, error, count } = await query
      if (error) throw error
      return { rows: (data ?? []) as unknown as TransactionWithRelations[], total: count ?? 0 }
    },
    () => localTransactions(userId, filters),
    async (result) => {
      await putRows(userId, 'transactions', baseRows(result.rows))
    },
  )
}

export async function fetchRecentTransactions(limit = 5): Promise<TransactionWithRelations[]> {
  const userId = await requireUserId()
  return runRead(
    async () => {
      const { data, error } = await supabase
        .from('transactions')
        .select(TRANSACTION_SELECT)
        .order('transaction_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit)
      if (error) throw error
      return (data ?? []) as unknown as TransactionWithRelations[]
    },
    () => localRecentTransactions(userId, limit),
    async (rows) => {
      await putRows(userId, 'transactions', baseRows(rows))
    },
  )
}

export async function fetchTransaction(id: string): Promise<TransactionWithRelations> {
  const userId = await requireUserId()
  return runRead(
    async () => {
      const { data, error } = await supabase
        .from('transactions')
        .select(TRANSACTION_SELECT)
        .eq('id', id)
        .single()
      if (error) throw error
      return data as unknown as TransactionWithRelations
    },
    () => localTransaction(userId, id),
    async (row) => {
      await putRows(userId, 'transactions', baseRows([row]))
    },
  )
}

function payloadFromInput(input: TransactionInput, userId: string) {
  const isTransfer = input.type === 'transfer'
  return {
    user_id: userId,
    account_id: input.account_id,
    transfer_account_id: isTransfer ? (input.transfer_account_id ?? null) : null,
    category_id: isTransfer ? null : (input.category_id ?? null),
    title: input.title.trim(),
    amount: input.amount,
    type: input.type,
    description: optionalText(input.description),
    payment_method: isTransfer ? null : (input.payment_method ?? null),
    transaction_date: input.transaction_date,
    notes: optionalText(input.notes),
  }
}

/**
 * A transfer is written through `create_transfer` online so it is atomic and
 * validated server-side. Offline the same single row is written to the mirror
 * and queued as a plain insert — the table's shape constraint and triggers
 * re-validate it when it uploads, so it can never be counted as income.
 */
export async function createTransaction(input: TransactionInput): Promise<Transaction> {
  const userId = await requireUserId()
  const payload = payloadFromInput(input, userId)
  const timestamp = nowIso()
  const localRow = { id: newId(), ...payload, created_at: timestamp, updated_at: timestamp } as Transaction

  return runInsert<Transaction>({
    userId,
    table: 'transactions',
    row: localRow,
    server: async () => {
      if (input.type === 'transfer') {
        const { data, error } = await supabase.rpc('create_transfer', {
          p_from_account_id: input.account_id,
          p_to_account_id: input.transfer_account_id ?? '',
          p_amount: input.amount,
          p_transaction_date: input.transaction_date,
          p_title: input.title.trim(),
          ...(input.description ? { p_description: input.description.trim() } : {}),
          ...(input.notes ? { p_notes: input.notes.trim() } : {}),
        })
        if (error) throw error
        return data as Transaction
      }

      const { data, error } = await supabase
        .from('transactions')
        .insert(payload)
        .select('*')
        .single()
      if (error) throw error
      return data as Transaction
    },
  })
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<Transaction> {
  const userId = await requireUserId()
  const payload = payloadFromInput(input, userId)
  const { user_id: _ignored, ...writable } = payload
  void _ignored

  return runUpdate<Transaction>({
    userId,
    table: 'transactions',
    id,
    patch: writable,
    server: async () => {
      const { data, error } = await supabase
        .from('transactions')
        .update(writable)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw error
      return data as Transaction
    },
  })
}

export async function deleteTransaction(id: string): Promise<void> {
  const userId = await requireUserId()
  return runDelete({
    userId,
    table: 'transactions',
    id,
    server: async () => {
      const { error } = await supabase.from('transactions').delete().eq('id', id)
      if (error) throw error
    },
  })
}
