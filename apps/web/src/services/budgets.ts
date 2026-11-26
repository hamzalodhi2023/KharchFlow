import type { Budget, BudgetInput, BudgetProgress } from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { requireUserId } from './session'

function toProgress(row: BudgetProgress & { spent: number | null; remaining: number | null; usage_percentage: number | null; is_overspent: boolean | null; is_current: boolean | null }): BudgetProgress {
  return {
    ...row,
    spent: row.spent ?? 0,
    remaining: row.remaining ?? 0,
    usage_percentage: row.usage_percentage ?? 0,
    is_overspent: row.is_overspent ?? false,
    is_current: row.is_current ?? false,
  }
}

/**
 * Spend, remaining and usage all come from the `budget_progress` view so the
 * client never recomputes budget math from transactions.
 */
export async function fetchBudgetProgress(): Promise<BudgetProgress[]> {
  const { data, error } = await supabase
    .from('budget_progress')
    .select('*')
    .order('start_date', { ascending: false })
    .order('name', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row) => toProgress(row as unknown as BudgetProgress))
}

export async function fetchBudgets(): Promise<Budget[]> {
  const { data, error } = await supabase
    .from('budgets')
    .select('*')
    .order('start_date', { ascending: false })
  if (error) throw error
  return (data ?? []) as Budget[]
}

export async function createBudget(input: BudgetInput): Promise<Budget> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('budgets')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      amount: input.amount,
      period: input.period,
      category_id: input.category_id ?? null,
      start_date: input.start_date,
      end_date: input.end_date,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Budget
}

export async function updateBudget(id: string, input: BudgetInput): Promise<Budget> {
  const { data, error } = await supabase
    .from('budgets')
    .update({
      name: input.name.trim(),
      amount: input.amount,
      period: input.period,
      category_id: input.category_id ?? null,
      start_date: input.start_date,
      end_date: input.end_date,
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Budget
}

export async function deleteBudget(id: string): Promise<void> {
  const { error } = await supabase.from('budgets').delete().eq('id', id)
  if (error) throw error
}
