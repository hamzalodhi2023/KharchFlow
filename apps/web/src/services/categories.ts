import type { Category, CategoryInput, CategoryType } from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { requireUserId } from './session'

/** Default system categories plus the caller's custom categories (RLS scoped). */
export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('is_default', { ascending: false })
    .order('type', { ascending: true })
    .order('name', { ascending: true })
  if (error) throw error
  return (data ?? []) as Category[]
}

export async function createCategory(input: CategoryInput): Promise<Category> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('categories')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      type: input.type,
      color: input.color,
      icon: input.icon,
      is_default: false,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Category
}

export async function updateCategory(id: string, input: CategoryInput): Promise<Category> {
  // RLS only allows updates on the caller's own non-default categories.
  const { data, error } = await supabase
    .from('categories')
    .update({
      name: input.name.trim(),
      type: input.type,
      color: input.color,
      icon: input.icon,
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Category
}

export interface CategoryUsage {
  transactions: number
  budgets: number
}

export async function countCategoryUsage(id: string): Promise<CategoryUsage> {
  const [transactions, budgets] = await Promise.all([
    supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('category_id', id),
    supabase.from('budgets').select('id', { count: 'exact', head: true }).eq('category_id', id),
  ])
  if (transactions.error) throw transactions.error
  if (budgets.error) throw budgets.error
  return { transactions: transactions.count ?? 0, budgets: budgets.count ?? 0 }
}

export interface DeleteCategoryResult {
  transactions_reassigned: number
  budgets_reassigned: number
}

/**
 * Deleting a category in use requires a replacement. The database performs the
 * reassignment and refuses a target whose budgets would overlap (23P01).
 */
export async function deleteCategory(
  id: string,
  reassignTo: string | null = null,
): Promise<DeleteCategoryResult> {
  const { data, error } = await supabase.rpc('delete_category', {
    p_category_id: id,
    ...(reassignTo ? { p_reassign_to_category_id: reassignTo } : {}),
  })
  if (error) throw error
  const row = (data as DeleteCategoryResult[] | null)?.[0]
  return row ?? { transactions_reassigned: 0, budgets_reassigned: 0 }
}

export function categoriesByType(categories: Category[], type: CategoryType): Category[] {
  return categories.filter((category) => category.type === type)
}
