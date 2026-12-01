/**
 * Local reads. Each function answers from the per-user mirror with the same
 * shape the Supabase path returns, so components do not know which one served
 * them. Derivations mirror the SQL views exactly (see derive.ts).
 */

import type {
  Account,
  AccountBalance,
  Bill,
  BillPayment,
  Budget,
  BudgetProgress,
  BudgetUtilizationRow,
  Category,
  CategoryBreakdownRow,
  CategoryType,
  FinancialSummary,
  MonthlyTrendRow,
  RecurringTransaction,
  SavingsContribution,
  SavingsGoal,
  Transaction,
  TransactionFilterInput,
  TransactionWithRelations,
} from '@spendwise/shared'
import { TRANSACTIONS_PAGE_SIZE } from '@spendwise/shared'
import { getAll, readSnapshot } from './db'
import {
  deriveAccountBalances,
  deriveBudgetProgress,
  deriveBudgetUtilization,
  deriveCategoryBreakdown,
  deriveFinancialSummary,
  deriveMonthlyTrends,
  deriveTotalBalance,
} from './derive'

function withRelations(transaction: Transaction, snapshot: { accounts: Account[]; categories: Category[] }): TransactionWithRelations {
  const account = snapshot.accounts.find((row) => row.id === transaction.account_id) ?? null
  const transferAccount =
    snapshot.accounts.find((row) => row.id === transaction.transfer_account_id) ?? null
  const category = snapshot.categories.find((row) => row.id === transaction.category_id) ?? null

  return {
    ...transaction,
    category: category
      ? { id: category.id, name: category.name, color: category.color, icon: category.icon }
      : null,
    account: account ? { id: account.id, name: account.name, account_type: account.account_type } : null,
    transfer_account: transferAccount
      ? { id: transferAccount.id, name: transferAccount.name, account_type: transferAccount.account_type }
      : null,
  }
}

export async function localAccountBalances(userId: string): Promise<AccountBalance[]> {
  const snapshot = await readSnapshot(userId)
  return deriveAccountBalances(snapshot.accounts, snapshot.transactions)
}

export async function localAccounts(userId: string): Promise<Account[]> {
  const snapshot = await readSnapshot(userId)
  return [...snapshot.accounts].sort((left, right) => left.opening_date.localeCompare(right.opening_date))
}

export async function localCategories(userId: string): Promise<Category[]> {
  const snapshot = await readSnapshot(userId)
  return [...snapshot.categories].sort(
    (left, right) =>
      Number(right.is_default) - Number(left.is_default) ||
      left.type.localeCompare(right.type) ||
      left.name.localeCompare(right.name),
  )
}

export async function localBudgets(userId: string): Promise<Budget[]> {
  const snapshot = await readSnapshot(userId)
  return [...snapshot.budgets].sort((left, right) => right.start_date.localeCompare(left.start_date))
}

export async function localBudgetProgress(userId: string): Promise<BudgetProgress[]> {
  const snapshot = await readSnapshot(userId)
  return deriveBudgetProgress(snapshot.budgets, snapshot.categories, snapshot.transactions)
}

function sanitizeSearchTerm(term: string): string {
  return term.replace(/[%,()*]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
}

export async function localTransactions(
  userId: string,
  filters: TransactionFilterInput,
): Promise<{ rows: TransactionWithRelations[]; total: number }> {
  const snapshot = await readSnapshot(userId)
  const search = sanitizeSearchTerm(filters.search ?? '')

  const filtered = snapshot.transactions.filter((row) => {
    if (filters.type !== 'all' && row.type !== filters.type) return false
    if (filters.account_id && row.account_id !== filters.account_id && row.transfer_account_id !== filters.account_id) {
      return false
    }
    if (filters.category_id && row.category_id !== filters.category_id) return false
    if (filters.date_from && row.transaction_date < filters.date_from) return false
    if (filters.date_to && row.transaction_date > filters.date_to) return false
    if (search) {
      const haystack = `${row.title} ${row.description ?? ''} ${row.notes ?? ''}`.toLowerCase()
      if (!haystack.includes(search)) return false
    }
    return true
  })

  const direction = filters.sort_dir === 'asc' ? 1 : -1
  const sortBy = filters.sort_by
  filtered.sort((left, right) => {
    let compare = 0
    if (sortBy === 'amount') compare = left.amount - right.amount
    else compare = left.transaction_date.localeCompare(right.transaction_date)
    if (compare === 0) compare = left.created_at.localeCompare(right.created_at)
    if (compare === 0) compare = left.id.localeCompare(right.id)
    return compare * direction
  })

  const pageSize = filters.page_size || TRANSACTIONS_PAGE_SIZE
  const page = Math.max(1, filters.page)
  const start = (page - 1) * pageSize

  return {
    total: filtered.length,
    rows: filtered.slice(start, start + pageSize).map((row) => withRelations(row, snapshot)),
  }
}

export async function localRecentTransactions(
  userId: string,
  limit = 5,
): Promise<TransactionWithRelations[]> {
  const snapshot = await readSnapshot(userId)
  return [...snapshot.transactions]
    .sort(
      (left, right) =>
        right.transaction_date.localeCompare(left.transaction_date) ||
        right.created_at.localeCompare(left.created_at),
    )
    .slice(0, limit)
    .map((row) => withRelations(row, snapshot))
}

export async function localTransaction(
  userId: string,
  id: string,
): Promise<TransactionWithRelations> {
  const snapshot = await readSnapshot(userId)
  const row = snapshot.transactions.find((transaction) => transaction.id === id)
  if (!row) throw new Error('This transaction is not available offline yet.')
  return withRelations(row, snapshot)
}

export async function localTotalBalance(userId: string): Promise<number> {
  return deriveTotalBalance(await localAccountBalances(userId))
}

export async function localFinancialSummary(
  userId: string,
  start: string,
  end: string,
): Promise<FinancialSummary> {
  const snapshot = await readSnapshot(userId)
  return deriveFinancialSummary(snapshot.transactions, start, end)
}

export async function localCategoryBreakdown(
  userId: string,
  start: string,
  end: string,
  type: CategoryType = 'expense',
): Promise<CategoryBreakdownRow[]> {
  const snapshot = await readSnapshot(userId)
  return deriveCategoryBreakdown(snapshot.transactions, snapshot.categories, start, end, type)
}

export async function localMonthlyTrends(userId: string, months = 6): Promise<MonthlyTrendRow[]> {
  const snapshot = await readSnapshot(userId)
  return deriveMonthlyTrends(snapshot.transactions, months)
}

/** Scheduled transactions, newest start date first. */
export async function localRecurringTransactions(
  userId: string,
): Promise<RecurringTransaction[]> {
  const rows = await getAll<RecurringTransaction>(userId, 'recurring_transactions')
  return rows.sort(
    (left, right) =>
      Number(right.status === 'active') - Number(left.status === 'active') ||
      left.next_occurrence_date.localeCompare(right.next_occurrence_date) ||
      left.title.localeCompare(right.title),
  )
}

export async function localSavingsGoals(userId: string): Promise<SavingsGoal[]> {
  const rows = await getAll<SavingsGoal>(userId, 'savings_goals')
  return rows.sort(
    (left, right) =>
      Number(right.status === 'active') - Number(left.status === 'active') ||
      left.name.localeCompare(right.name),
  )
}

export async function localSavingsContributions(
  userId: string,
): Promise<SavingsContribution[]> {
  return getAll<SavingsContribution>(userId, 'savings_contributions')
}

export async function localBills(userId: string): Promise<Bill[]> {
  const rows = await getAll<Bill>(userId, 'bills')
  return rows.sort((left, right) => left.due_date.localeCompare(right.due_date))
}

export async function localBillPayments(userId: string): Promise<BillPayment[]> {
  return getAll<BillPayment>(userId, 'bill_payments')
}

export async function localBudgetUtilization(
  userId: string,
  asOf: string,
): Promise<BudgetUtilizationRow[]> {
  const snapshot = await readSnapshot(userId)
  return deriveBudgetUtilization(snapshot.budgets, snapshot.categories, snapshot.transactions, asOf)
}
