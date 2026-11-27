import type { Account, AccountBalance, AccountInput } from '@spendwise/shared'
import type { Database } from '@/types/database.types'
import { supabase } from '@/lib/supabase'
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

/**
 * Balances come from the `account_balances` view, never from client arithmetic:
 * the view applies the opening balance plus every movement dated on or after the
 * opening date, including both sides of transfers.
 */
export async function fetchAccountBalances(): Promise<AccountBalance[]> {
  const { data, error } = await supabase
    .from('account_balances')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return ((data ?? []) as AccountBalanceRow[]).map(toBalance)
}

export async function fetchAccounts(): Promise<Account[]> {
  const { data, error } = await supabase
    .from('accounts')
    .select('*')
    .order('opening_date', { ascending: true })
  if (error) throw error
  return (data ?? []) as Account[]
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

  let { data, error } = await attempt(isOpeningDateStored())

  if (error && isOpeningDateStored() && isMissingOpeningDateColumn(error)) {
    openingDateColumn = false
    ;({ data, error } = await attempt(false))
  } else if (!error) {
    openingDateColumn = true
  }

  if (error) throw error
  return data as Account
}

export async function updateAccount(id: string, input: AccountInput): Promise<Account> {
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

  let { data, error } = await attempt(isOpeningDateStored())

  if (error && isOpeningDateStored() && isMissingOpeningDateColumn(error)) {
    openingDateColumn = false
    ;({ data, error } = await attempt(false))
  } else if (!error) {
    openingDateColumn = true
  }

  if (error) throw error
  return data as Account
}

/**
 * Deleting an account with recorded transactions fails with a foreign-key
 * error; callers surface that as "this account still has transactions".
 */
export async function deleteAccount(id: string): Promise<void> {
  const { error } = await supabase.from('accounts').delete().eq('id', id)
  if (error) throw error
}

export async function countAccountTransactions(id: string): Promise<number> {
  const { count, error } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .or(`account_id.eq.${id},transfer_account_id.eq.${id}`)
  if (error) throw error
  return count ?? 0
}
