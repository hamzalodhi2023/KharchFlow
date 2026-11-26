import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CategoryInput } from '@spendwise/shared'
import { invalidateFinancialData } from '@/lib/invalidate'
import { queryKeys } from '@/lib/query-client'
import { createCategory, deleteCategory, fetchCategories, updateCategory } from '@/services/categories'

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: fetchCategories,
    staleTime: 5 * 60_000,
  })
}

export function useCreateCategory() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: CategoryInput) => createCategory(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useUpdateCategory() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CategoryInput }) => updateCategory(id, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.categories })
      void client.invalidateQueries({ queryKey: ['transactions'] })
      void client.invalidateQueries({ queryKey: ['budgets'] })
    },
  })
}

export function useDeleteCategory() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reassignTo }: { id: string; reassignTo?: string | null }) =>
      deleteCategory(id, reassignTo ?? null),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.categories })
      invalidateFinancialData(client)
    },
  })
}
