/**
 * Offline derivations.
 *
 * These mirror the SQL views/functions in supabase/migrations/003 and 008 so an
 * offline read shows the same numbers as an online one:
 *   - account balance = opening_balance + movements dated on/after opening_date
 *   - budgets/analytics use expense rows only; transfers move money but are
 *     never income or expenses
 *   - opening balances are never counted as income
 *
 * Everything is pure so it can be unit-tested without IndexedDB or a network.
 */

import type {
  Account,
  AccountBalance,
  Budget,
  BudgetProgress,
  BudgetUtilizationRow,
  Category,
  CategoryBreakdownRow,
  CategoryType,
  FinancialSummary,
  MonthlyTrendRow,
  Transaction,
} from '@spendwise/shared'
import { monthBounds, todayIso } from '@/lib/dates'

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function sum(values: number[]): number {
  return round2(values.reduce((total, value) => total + value, 0))
}

/**
 * Opening balance total for the dashboard. Only accounts whose opening balance
 * belongs to the current books are included — every account qualifies, because
 * opening_balance is always the balance on that account's opening date.
 */
export function sumOpeningBalances(balances: Pick<AccountBalance, 'opening_balance'>[]): number {
  return sum(balances.map((row) => row.opening_balance))
}

export function deriveAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
): AccountBalance[] {
  return accounts
    .map((account) => {
      let movement = 0
      let income = 0
      let expense = 0
      let transferIn = 0
      let transferOut = 0
      let count = 0

      for (const t of transactions) {
        // Rows before the opening date are outside the account's books; the view
        // excludes them so the opening balance is never counted twice.
        if (t.transaction_date < account.opening_date) continue
        const isSource = t.account_id === account.id
        const isDestination = t.transfer_account_id === account.id
        if (!isSource && !isDestination) continue

        count += 1
        if (t.type === 'income' && isSource) {
          income += t.amount
          movement += t.amount
        } else if (t.type === 'expense' && isSource) {
          expense += t.amount
          movement -= t.amount
        } else if (t.type === 'transfer') {
          if (isSource) {
            transferOut += t.amount
            movement -= t.amount
          }
          if (isDestination) {
            transferIn += t.amount
            movement += t.amount
          }
        }
      }

      const balance: AccountBalance = {
        account_id: account.id,
        user_id: account.user_id,
        name: account.name,
        account_type: account.account_type,
        currency: account.currency,
        opening_balance: account.opening_balance,
        opening_date: account.opening_date ?? account.created_at.slice(0, 10),
        current_balance: round2(account.opening_balance + movement),
        income_total: round2(income),
        expense_total: round2(expense),
        transfer_in_total: round2(transferIn),
        transfer_out_total: round2(transferOut),
        transaction_count: count,
        created_at: account.created_at,
        updated_at: account.updated_at,
      }
      return balance
    })
    .sort((left, right) => left.name.localeCompare(right.name))
}

function spentForBudget(
  budget: Budget,
  transactions: Transaction[],
  capDate?: string,
): number {
  const end = capDate && capDate < budget.end_date ? capDate : budget.end_date
  return sum(
    transactions
      .filter(
        (t) =>
          t.type === 'expense' &&
          t.transaction_date >= budget.start_date &&
          t.transaction_date <= end &&
          (budget.category_id === null || t.category_id === budget.category_id),
      )
      .map((t) => t.amount),
  )
}

export function deriveBudgetProgress(
  budgets: Budget[],
  categories: Category[],
  transactions: Transaction[],
  today: string = todayIso(),
): BudgetProgress[] {
  const byId = new Map(categories.map((category) => [category.id, category]))

  return [...budgets]
    .sort(
      (left, right) =>
        right.start_date.localeCompare(left.start_date) || left.name.localeCompare(right.name),
    )
    .map((budget) => {
      const category = budget.category_id ? byId.get(budget.category_id) : undefined
      const spent = spentForBudget(budget, transactions)
      const remaining = round2(budget.amount - spent)

      const progress: BudgetProgress = {
        budget_id: budget.id,
        user_id: budget.user_id,
        name: budget.name,
        category_id: budget.category_id,
        category_name: category?.name ?? null,
        category_color: category?.color ?? null,
        category_icon: category?.icon ?? null,
        amount: budget.amount,
        period: budget.period,
        start_date: budget.start_date,
        end_date: budget.end_date,
        spent,
        remaining,
        usage_percentage: budget.amount > 0 ? round2((spent / budget.amount) * 100) : 0,
        is_overspent: spent > budget.amount,
        is_current: today >= budget.start_date && today <= budget.end_date,
        created_at: budget.created_at,
        updated_at: budget.updated_at,
      }
      return progress
    })
}

export function deriveFinancialSummary(
  transactions: Transaction[],
  start: string,
  end: string,
): FinancialSummary {
  const rows = transactions.filter(
    (t) =>
      t.type !== 'transfer' && t.transaction_date >= start && t.transaction_date <= end,
  )
  const income = sum(rows.filter((t) => t.type === 'income').map((t) => t.amount))
  const expenses = sum(rows.filter((t) => t.type === 'expense').map((t) => t.amount))

  return {
    total_income: income,
    total_expenses: expenses,
    net_savings: round2(income - expenses),
    savings_rate: income > 0 ? round2(((income - expenses) / income) * 100) : 0,
    transaction_count: rows.length,
    income_count: rows.filter((t) => t.type === 'income').length,
    expense_count: rows.filter((t) => t.type === 'expense').length,
  }
}

export function deriveCategoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  start: string,
  end: string,
  type: CategoryType,
): CategoryBreakdownRow[] {
  const byId = new Map(categories.map((category) => [category.id, category]))
  const groups = new Map<string | null, { total: number; count: number }>()

  for (const t of transactions) {
    if (t.type !== type) continue
    if (t.transaction_date < start || t.transaction_date > end) continue
    const key = t.category_id
    const current = groups.get(key) ?? { total: 0, count: 0 }
    current.total += t.amount
    current.count += 1
    groups.set(key, current)
  }

  const overall = sum([...groups.values()].map((group) => group.total))

  return [...groups.entries()]
    .map(([categoryId, group]) => {
      const category = categoryId ? byId.get(categoryId) : undefined
      return {
        category_id: categoryId,
        category_name: category?.name ?? 'Uncategorized',
        category_color: category?.color ?? '#64748B',
        category_icon: category?.icon ?? 'circle',
        total: round2(group.total),
        transaction_count: group.count,
        share_percentage: overall > 0 ? round2((group.total / overall) * 100) : 0,
      }
    })
    .sort((left, right) => right.total - left.total)
}

export function deriveMonthlyTrends(
  transactions: Transaction[],
  months: number,
  today: string = todayIso(),
): MonthlyTrendRow[] {
  const count = Math.max(1, Math.round(months))
  const currentStart = monthBounds(today).start
  const rows: MonthlyTrendRow[] = []

  for (let index = count - 1; index >= 0; index -= 1) {
    const [yearText, monthText] = currentStart.split('-')
    const date = new Date(Number(yearText), Number(monthText) - 1 - index, 1)
    const monthIso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`
    const start = monthBounds(monthIso)
    const income = sum(
      transactions
        .filter(
          (t) =>
            t.type === 'income' && t.transaction_date >= start.start && t.transaction_date <= start.end,
        )
        .map((t) => t.amount),
    )
    const expenses = sum(
      transactions
        .filter(
          (t) =>
            t.type === 'expense' && t.transaction_date >= start.start && t.transaction_date <= start.end,
        )
        .map((t) => t.amount),
    )

    rows.push({
      month_start: start.start,
      month_label: new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(date),
      income,
      expenses,
      net: round2(income - expenses),
    })
  }

  return rows
}

export function deriveBudgetUtilization(
  budgets: Budget[],
  categories: Category[],
  transactions: Transaction[],
  asOf: string = todayIso(),
): BudgetUtilizationRow[] {
  const budgetById = new Map(budgets.map((budget) => [budget.id, budget]))
  const byId = new Map(categories.map((category) => [category.id, category]))
  return deriveBudgetProgress(budgets, categories, transactions, asOf)
    .map((progress) => {
      const category = progress.category_id ? byId.get(progress.category_id) : undefined
      const budget = budgetById.get(progress.budget_id)
      return {
        budget_id: progress.budget_id,
        name: progress.name,
        category_id: progress.category_id,
        category_name: category?.name ?? null,
        category_color: category?.color ?? null,
        category_icon: category?.icon ?? null,
        amount: progress.amount,
        period: progress.period,
        start_date: progress.start_date,
        end_date: progress.end_date,
        // Utilization is capped at as_of, like get_budget_utilization.
        spent: budget ? spentForBudget(budget, transactions, asOf) : 0,
        remaining: progress.remaining,
        usage_percentage: progress.usage_percentage,
        is_overspent: progress.is_overspent,
        is_current: progress.is_current,
      }
    })
    .map((row) => ({
      ...row,
      remaining: round2(row.amount - row.spent),
      usage_percentage: row.amount > 0 ? round2((row.spent / row.amount) * 100) : 0,
      is_overspent: row.spent > row.amount,
    }))
    .sort((left, right) => right.start_date.localeCompare(left.start_date) || left.name.localeCompare(right.name))
}

export function deriveTotalBalance(balances: Pick<AccountBalance, 'current_balance'>[]): number {
  return sum(balances.map((row) => row.current_balance))
}
