import type { Account, AccountBalance, AccountInput } from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { requireUserId } from './session'

function toBalance(row: {
  account_id: string
  user_id: string
  name: string
  account_type: AccountBalance['account_type']
  currency: string
  opening_balance: number
  current_balance: number | null
  income_total: number | null
  expense_total: number | null
  transfer_in_total: number | null
  transfer_out_total: number | null
  transaction_count: number | null
  created_at: string
  updated_at: string
}): AccountBalance {
  return {
    account_id: row.account_id,
    user_id: row.user_id,
    name: row.name,
    account_type: row.account_type,
    currency: row.currency,
    opening_balance: row.opening_balance,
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
 * the view applies opening balances, income, expenses and both transfer sides.
 */
export async function fetchAccountBalances(): Promise<AccountBalance[]> {
  const { data, error } = await supabase
    .from('account_balances')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return (data ?? []).map(toBalance)
}

export async function fetchAccounts(): Promise<Account[]> {
  const { data, error } = await supabase
    .from('accounts')
    .select('*')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as Account[]
}

export async function createAccount(input: AccountInput): Promise<Account> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('accounts')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      account_type: input.account_type,
      opening_balance: input.opening_balance,
      currency: input.currency,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Account
}

export async function updateAccount(id: string, input: AccountInput): Promise<Account> {
  // user_id is intentionally not writable: ownership never moves between users.
  const { data, error } = await supabase
    .from('accounts')
    .update({
      name: input.name.trim(),
      account_type: input.account_type,
      opening_balance: input.opening_balance,
      currency: input.currency,
    })
    .eq('id', id)
    .select('*')
    .single()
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
