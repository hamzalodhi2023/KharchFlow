import type { Category, CategoryInput, CategoryType } from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { deleteRow, putRow, readSnapshot } from '@/offline/db'
import {
  isNetworkError,
  isOffline,
  newId,
  nowIso,
  queueRpc,
  runInsert,
  runRead,
  runUpdate,
} from '@/offline/api'
import { localCategories } from '@/offline/local'
import { requireUserId } from './session'

/** Default system categories plus the caller's custom categories (RLS scoped). */
export async function fetchCategories(): Promise<Category[]> {
  const userId = await requireUserId()
  return runRead(
    async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('is_default', { ascending: false })
        .order('type', { ascending: true })
        .order('name', { ascending: true })
      if (error) throw error
      return (data ?? []) as Category[]
    },
    () => localCategories(userId),
  )
}

export async function createCategory(input: CategoryInput): Promise<Category> {
  const userId = await requireUserId()
  const payload = {
    user_id: userId,
    name: input.name.trim(),
    type: input.type,
    color: input.color,
    icon: input.icon,
    is_default: false,
  }
  const timestamp = nowIso()
  const localRow: Category = { id: newId(), ...payload, created_at: timestamp, updated_at: timestamp }

  return runInsert<Category>({
    userId,
    table: 'categories',
    row: localRow,
    server: async () => {
      const { data, error } = await supabase
        .from('categories')
        .insert(payload)
        .select('*')
        .single()
      if (error) throw error
      return data as Category
    },
  })
}

export async function updateCategory(id: string, input: CategoryInput): Promise<Category> {
  const userId = await requireUserId()
  const patch = {
    name: input.name.trim(),
    type: input.type,
    color: input.color,
    icon: input.icon,
  }

  return runUpdate<Category>({
    userId,
    table: 'categories',
    id,
    patch,
    server: async () => {
      // RLS only allows updates on the caller's own non-default categories.
      const { data, error } = await supabase
        .from('categories')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw error
      return data as Category
    },
  })
}

export interface CategoryUsage {
  transactions: number
  budgets: number
}

export async function countCategoryUsage(id: string): Promise<CategoryUsage> {
  const userId = await requireUserId()
  if (isOffline()) {
    const snapshot = await readSnapshot(userId)
    return {
      transactions: snapshot.transactions.filter((row) => row.category_id === id).length,
      budgets: snapshot.budgets.filter((row) => row.category_id === id).length,
    }
  }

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
 * reassignment atomically and refuses a target whose budgets would overlap
 * (23P01). Offline the same reassignment is applied to the mirror and replayed
 * through the RPC on reconnect.
 */
export async function deleteCategory(
  id: string,
  reassignTo: string | null = null,
): Promise<DeleteCategoryResult> {
  const userId = await requireUserId()

  const runRpc = async () => {
    const { data, error } = await supabase.rpc('delete_category', {
      p_category_id: id,
      ...(reassignTo ? { p_reassign_to_category_id: reassignTo } : {}),
    })
    if (error) throw error
    const row = (data as DeleteCategoryResult[] | null)?.[0]
    return row ?? { transactions_reassigned: 0, budgets_reassigned: 0 }
  }

  if (!isOffline()) {
    try {
      const result = await runRpc()
      await deleteRow(userId, 'categories', id)
      return result
    } catch (error) {
      if (!isNetworkError(error)) throw error
    }
  }

  const snapshot = await readSnapshot(userId)
  const affectedTransactions = snapshot.transactions.filter((row) => row.category_id === id)
  const affectedBudgets = snapshot.budgets.filter((row) => row.category_id === id)

  if (!reassignTo && (affectedTransactions.length > 0 || affectedBudgets.length > 0)) {
    throw new Error('This category is used by saved records. Choose a replacement offline too.')
  }

  if (reassignTo) {
    for (const row of affectedTransactions) {
      await putRow(userId, 'transactions', { ...row, category_id: reassignTo, updated_at: nowIso() })
    }
    for (const row of affectedBudgets) {
      await putRow(userId, 'budgets', { ...row, category_id: reassignTo, updated_at: nowIso() })
    }
  }
  await deleteRow(userId, 'categories', id)

  await queueRpc({
    userId,
    rpcName: 'delete_category',
    payload: { p_category_id: id, ...(reassignTo ? { p_reassign_to_category_id: reassignTo } : {}) },
    rowId: id,
    server: async () => {
      await runRpc()
    },
  })

  return {
    transactions_reassigned: affectedTransactions.length,
    budgets_reassigned: affectedBudgets.length,
  }
}

export function categoriesByType(categories: Category[], type: CategoryType): Category[] {
  return categories.filter((category) => category.type === type)
}
