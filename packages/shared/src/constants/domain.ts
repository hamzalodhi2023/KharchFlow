/**
 * Domain constants shared by the web app, tests and documentation.
 * They mirror the PostgreSQL enums in supabase/migrations/001_initial_schema.sql
 * and the seeded default categories in 005_seed_categories.sql.
 */

export const ACCOUNT_TYPES = ['cash', 'bank', 'digital_wallet'] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Cash',
  bank: 'Bank',
  digital_wallet: 'Digital Wallet',
}

export const CATEGORY_TYPES = ['income', 'expense'] as const
export type CategoryType = (typeof CATEGORY_TYPES)[number]

export const CATEGORY_TYPE_LABELS: Record<CategoryType, string> = {
  income: 'Income',
  expense: 'Expense',
}

export const TRANSACTION_TYPES = ['income', 'expense', 'transfer'] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
}

export const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'mobile_wallet', 'other'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank Transfer',
  mobile_wallet: 'Mobile Wallet',
  other: 'Other',
}

export const BUDGET_PERIODS = ['monthly', 'custom'] as const
export type BudgetPeriod = (typeof BUDGET_PERIODS)[number]

export const BUDGET_PERIOD_LABELS: Record<BudgetPeriod, string> = {
  monthly: 'Monthly',
  custom: 'Custom range',
}

export const RECURRENCE_FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'] as const
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number]

export const RECURRENCE_FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
}

export const RECURRING_STATUSES = ['active', 'paused', 'cancelled'] as const
export type RecurringStatus = (typeof RECURRING_STATUSES)[number]

export const RECURRING_STATUS_LABELS: Record<RecurringStatus, string> = {
  active: 'Active',
  paused: 'Paused',
  cancelled: 'Cancelled',
}

export const GOAL_STATUSES = ['active', 'paused', 'completed', 'archived'] as const
export type GoalStatus = (typeof GOAL_STATUSES)[number]

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  active: 'Active',
  paused: 'Paused',
  completed: 'Completed',
  archived: 'Archived',
}

export const CONTRIBUTION_KINDS = ['deposit', 'withdrawal'] as const
export type ContributionKind = (typeof CONTRIBUTION_KINDS)[number]

export const BILL_FREQUENCIES = ['once', 'weekly', 'monthly', 'yearly'] as const
export type BillFrequency = (typeof BILL_FREQUENCIES)[number]

export const BILL_FREQUENCY_LABELS: Record<BillFrequency, string> = {
  once: 'One time',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
}

export const BILL_STATUSES = ['unpaid', 'paid'] as const
export type BillStatus = (typeof BILL_STATUSES)[number]

/** Thresholds at which a budget alert is raised, in percent of the limit. */
export const BUDGET_ALERT_THRESHOLDS = [50, 80, 100] as const
export type BudgetAlertThreshold = (typeof BUDGET_ALERT_THRESHOLDS)[number]

export interface CurrencyOption {
  code: string
  label: string
  symbol: string
}

export const CURRENCIES: readonly CurrencyOption[] = [
  { code: 'PKR', label: 'Pakistani Rupee', symbol: 'Rs' },
  { code: 'USD', label: 'US Dollar', symbol: '$' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'GBP', label: 'British Pound', symbol: '£' },
  { code: 'AED', label: 'UAE Dirham', symbol: 'AED' },
  { code: 'SAR', label: 'Saudi Riyal', symbol: 'SAR' },
  { code: 'INR', label: 'Indian Rupee', symbol: '₹' },
  { code: 'CAD', label: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', label: 'Australian Dollar', symbol: 'A$' },
] as const

export const DEFAULT_CURRENCY = 'PKR'
export const DEFAULT_TIMEZONE = 'Asia/Karachi'

export const SUPPORTED_TIMEZONES: readonly string[] = [
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Kolkata',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
] as const

export const DEFAULT_CATEGORIES: readonly {
  name: string
  type: CategoryType
  color: string
  icon: string
}[] = [
  { name: 'Food', type: 'expense', color: '#F97316', icon: 'utensils' },
  { name: 'Shopping', type: 'expense', color: '#EC4899', icon: 'shopping-bag' },
  { name: 'Transportation', type: 'expense', color: '#3B82F6', icon: 'car' },
  { name: 'Bills', type: 'expense', color: '#8B5CF6', icon: 'receipt' },
  { name: 'Entertainment', type: 'expense', color: '#F43F5E', icon: 'film' },
  { name: 'Health', type: 'expense', color: '#10B981', icon: 'heart-pulse' },
  { name: 'Education', type: 'expense', color: '#06B6D4', icon: 'graduation-cap' },
  { name: 'Travel', type: 'expense', color: '#14B8A6', icon: 'plane' },
  { name: 'Other', type: 'expense', color: '#64748B', icon: 'circle-ellipsis' },
  { name: 'Salary', type: 'income', color: '#22C55E', icon: 'briefcase' },
  { name: 'Freelancing', type: 'income', color: '#0EA5E9', icon: 'laptop' },
  { name: 'Business', type: 'income', color: '#6366F1', icon: 'building-2' },
  { name: 'Investments', type: 'income', color: '#84CC16', icon: 'trending-up' },
  { name: 'Gifts', type: 'income', color: '#D946EF', icon: 'gift' },
  { name: 'Other', type: 'income', color: '#64748B', icon: 'circle-ellipsis' },
] as const

export const CATEGORY_COLOR_PALETTE: readonly string[] = [
  '#F97316',
  '#EC4899',
  '#3B82F6',
  '#8B5CF6',
  '#F43F5E',
  '#10B981',
  '#06B6D4',
  '#14B8A6',
  '#22C55E',
  '#0EA5E9',
  '#6366F1',
  '#84CC16',
  '#D946EF',
  '#EAB308',
  '#64748B',
] as const

export const CATEGORY_ICON_OPTIONS: readonly string[] = [
  'utensils',
  'shopping-bag',
  'car',
  'receipt',
  'film',
  'heart-pulse',
  'graduation-cap',
  'plane',
  'house',
  'wifi',
  'phone',
  'dumbbell',
  'briefcase',
  'laptop',
  'building-2',
  'trending-up',
  'gift',
  'piggy-bank',
  'circle-ellipsis',
] as const

export const TRANSACTIONS_PAGE_SIZE = 20
export const MAX_TRANSACTION_AMOUNT = 999_999_999_999.99
export const MAX_NAME_LENGTH = 80
export const MAX_CATEGORY_NAME_LENGTH = 60

export const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/
