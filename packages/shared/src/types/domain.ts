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
  BillFrequency,
  BillStatus,
  BudgetPeriod,
  CategoryType,
  ContributionKind,
  GoalStatus,
  PaymentMethod,
  RecurrenceFrequency,
  RecurringStatus,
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

/**
 * A schedule that creates one transaction per occurrence. `next_occurrence_date`
 * is the next date that has not been materialised yet; it is advanced locally
 * and then synced, so a schedule never depends on a timer being awake.
 */
export interface RecurringTransaction {
  id: string
  user_id: string
  title: string
  description: string | null
  amount: number
  type: 'income' | 'expense'
  account_id: string
  category_id: string
  payment_method: PaymentMethod | null
  frequency: RecurrenceFrequency
  start_date: string
  end_date: string | null
  next_occurrence_date: string
  last_run_on: string | null
  status: RecurringStatus
  created_at: string
  updated_at: string
}

/** A goal target. Progress is derived from contributions, never stored. */
export interface SavingsGoal {
  id: string
  user_id: string
  name: string
  description: string | null
  target_amount: number
  currency: string
  target_date: string | null
  status: GoalStatus
  created_at: string
  updated_at: string
}

/** Money moved into (or out of) one goal. Never an income/expense transaction. */
export interface SavingsContribution {
  id: string
  user_id: string
  goal_id: string
  amount: number
  kind: ContributionKind
  contribution_date: string
  note: string | null
  /** Reused across retries so a replay cannot add the same money twice. */
  idempotency_key: string
  created_at: string
  updated_at: string
}

export interface Bill {
  id: string
  user_id: string
  name: string
  category_id: string | null
  amount: number | null
  currency: string
  due_date: string
  frequency: BillFrequency
  reminder_days_before: number
  status: BillStatus
  notes: string | null
  created_at: string
  updated_at: string
}

/** One row per bill + due date. The unique key is what stops double payment. */
export interface BillPayment {
  id: string
  user_id: string
  bill_id: string
  due_date: string
  amount: number | null
  paid_on: string
  idempotency_key: string
  created_at: string
}

/** Derived, never stored: a budget that crossed a threshold in its period. */
export interface BudgetAlert {
  key: string
  budget_id: string
  budget_name: string
  category_name: string | null
  threshold: number
  spent: number
  amount: number
  remaining: number
  usage_percentage: number
  period_start: string
  period_end: string
}

export interface SavingsGoalProgress extends SavingsGoal {
  saved_amount: number
  remaining_amount: number
  progress_percentage: number
  contribution_count: number
  is_complete: boolean
  is_overdue: boolean
}

export interface BillWithStatus extends Bill {
  status_label: 'paid' | 'unpaid' | 'overdue'
  is_overdue: boolean
  days_until_due: number
  last_paid_on: string | null
  payments: BillPayment[]
}

export type TransactionWithRelations = Transaction & {
  category: Pick<Category, 'id' | 'name' | 'color' | 'icon'> | null
  account: Pick<Account, 'id' | 'name' | 'account_type'> | null
  transfer_account: Pick<Account, 'id' | 'name' | 'account_type'> | null
}
