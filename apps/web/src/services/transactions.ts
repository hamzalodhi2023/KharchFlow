import type {
  Transaction,
  TransactionFilterInput,
  TransactionInput,
  TransactionWithRelations,
} from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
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

  const { data, error, count } = await query
  if (error) throw error
  return { rows: (data ?? []) as unknown as TransactionWithRelations[], total: count ?? 0 }
}

export async function fetchRecentTransactions(limit = 5): Promise<TransactionWithRelations[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select(TRANSACTION_SELECT)
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as unknown as TransactionWithRelations[]
}

export async function fetchTransaction(id: string): Promise<TransactionWithRelations> {
  const { data, error } = await supabase.from('transactions').select(TRANSACTION_SELECT).eq('id', id).single()
  if (error) throw error
  return data as unknown as TransactionWithRelations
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
 * A transfer is written through `create_transfer` so the row is atomic and the
 * source/destination accounts are validated server-side.
 */
export async function createTransaction(input: TransactionInput): Promise<Transaction> {
  const userId = await requireUserId()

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
    .insert(payloadFromInput(input, userId))
    .select('*')
    .single()
  if (error) throw error
  return data as Transaction
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<Transaction> {
  const userId = await requireUserId()
  const payload = payloadFromInput(input, userId)
  const { user_id: _ignored, ...writable } = payload
  void _ignored

  const { data, error } = await supabase
    .from('transactions')
    .update(writable)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Transaction
}

export async function deleteTransaction(id: string): Promise<void> {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
}
