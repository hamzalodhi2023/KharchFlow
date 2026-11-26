import type {
  BudgetUtilizationRow,
  CategoryBreakdownRow,
  CategoryType,
  FinancialSummary,
  MonthlyTrendRow,
} from '@spendwise/shared'
import { supabase } from '@/lib/supabase'

/**
 * Every analytics figure is produced by a database RPC scoped to auth.uid().
 * Nothing here re-derives financial totals from list data.
 */
export async function fetchTotalBalance(): Promise<number> {
  const { data, error } = await supabase.rpc('get_total_balance')
  if (error) throw error
  return typeof data === 'number' ? data : Number(data ?? 0)
}

export async function fetchFinancialSummary(start: string, end: string): Promise<FinancialSummary> {
  const { data, error } = await supabase.rpc('get_financial_summary', {
    p_start_date: start,
    p_end_date: end,
  })
  if (error) throw error
  const row = (data as FinancialSummary[] | null)?.[0]
  return (
    row ?? {
      total_income: 0,
      total_expenses: 0,
      net_savings: 0,
      savings_rate: 0,
      transaction_count: 0,
      income_count: 0,
      expense_count: 0,
    }
  )
}

export async function fetchMonthlyTrends(months = 6): Promise<MonthlyTrendRow[]> {
  const { data, error } = await supabase.rpc('get_monthly_trends', { p_months: months })
  if (error) throw error
  return (data ?? []) as MonthlyTrendRow[]
}

export async function fetchCategoryBreakdown(
  start: string,
  end: string,
  type: CategoryType = 'expense',
): Promise<CategoryBreakdownRow[]> {
  const { data, error } = await supabase.rpc('get_category_breakdown', {
    p_start_date: start,
    p_end_date: end,
    p_type: type,
  })
  if (error) throw error
  return (data ?? []) as CategoryBreakdownRow[]
}

export async function fetchTopSpendingCategories(
  start: string,
  end: string,
  limit = 5,
): Promise<CategoryBreakdownRow[]> {
  const { data, error } = await supabase.rpc('get_top_spending_categories', {
    p_start_date: start,
    p_end_date: end,
    p_limit: limit,
  })
  if (error) throw error
  return (data ?? []) as CategoryBreakdownRow[]
}

export async function fetchBudgetUtilization(asOf: string): Promise<BudgetUtilizationRow[]> {
  const { data, error } = await supabase.rpc('get_budget_utilization', { p_as_of: asOf })
  if (error) throw error
  return (data ?? []) as BudgetUtilizationRow[]
}
