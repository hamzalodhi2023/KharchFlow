/**
 * Domain types shared by the web app.
 *
 * Database row types are generated from the live schema into
 * apps/web/src/types/database.types.ts (`npm run db:types`). These interfaces
 * describe the API surface the app consumes and are intentionally kept free of
 * generated types so they can be used before codegen runs.
 */

import type {
  AccountType,
  BudgetPeriod,
  CategoryType,
  PaymentMethod,
  TransactionType,
} from '../constants/domain'

export interface Profile {
  id: string
  full_name: string
  email: string
  preferred_currency: string
  timezone: string
  created_at: string
  updated_at: string
}

export interface Account {
  id: string
  user_id: string
  name: string
  account_type: AccountType
  opening_balance: number
  /** Calendar date the opening balance refers to (`YYYY-MM-DD`). */
  opening_date: string
  currency: string
  created_at: string
  updated_at: string
}

export interface Category {
  id: string
  user_id: string | null
  name: string
  type: CategoryType
  color: string
  icon: string
  is_default: boolean
  created_at: string
  updated_at: string
}

export interface Transaction {
  id: string
  user_id: string
  account_id: string
  transfer_account_id: string | null
  category_id: string | null
  title: string
  amount: number
  type: TransactionType
  description: string | null
  payment_method: PaymentMethod | null
  transaction_date: string
  notes: string | null
  created_at: string
  updated_at: string
}

export interface Budget {
  id: string
  user_id: string
  category_id: string | null
  name: string
  amount: number
  period: BudgetPeriod
  start_date: string
  end_date: string
  created_at: string
  updated_at: string
}

/** Row returned by the public.account_balances view. */
export interface AccountBalance {
  account_id: string
  user_id: string
  name: string
  account_type: AccountType
  currency: string
  opening_balance: number
  opening_date: string
  current_balance: number
  income_total: number
  expense_total: number
  transfer_in_total: number
  transfer_out_total: number
  transaction_count: number
  created_at: string
  updated_at: string
}

/** Row returned by the public.budget_progress view. */
export interface BudgetProgress {
  budget_id: string
  user_id: string
  name: string
  category_id: string | null
  category_name: string | null
  category_color: string | null
  category_icon: string | null
  amount: number
  period: BudgetPeriod
  start_date: string
  end_date: string
  spent: number
  remaining: number
  usage_percentage: number
  is_overspent: boolean
  is_current: boolean
  created_at: string
  updated_at: string
}

/** public.get_financial_summary(...) */
export interface FinancialSummary {
  total_income: number
  total_expenses: number
  net_savings: number
  savings_rate: number
  transaction_count: number
  income_count: number
  expense_count: number
}

/** public.get_category_breakdown(...) and get_top_spending_categories(...) */
export interface CategoryBreakdownRow {
  category_id: string | null
  category_name: string
  category_color: string
  category_icon: string
  total: number
  transaction_count: number
  share_percentage: number
}

/** public.get_monthly_trends(...) */
export interface MonthlyTrendRow {
  month_start: string
  month_label: string
  income: number
  expenses: number
  net: number
}

/** public.get_budget_utilization(...) */
export interface BudgetUtilizationRow {
  budget_id: string
  name: string
  category_id: string | null
  category_name: string | null
  category_color: string | null
  category_icon: string | null
  amount: number
  period: BudgetPeriod
  start_date: string
  end_date: string
  spent: number
  remaining: number
  usage_percentage: number
  is_overspent: boolean
  is_current: boolean
}

export interface PaginatedResult<T> {
  rows: T[]
  total: number
  page: number
  pageSize: number
}

export type TransactionWithRelations = Transaction & {
  category: Pick<Category, 'id' | 'name' | 'color' | 'icon'> | null
  account: Pick<Account, 'id' | 'name' | 'account_type'> | null
  transfer_account: Pick<Account, 'id' | 'name' | 'account_type'> | null
}
