import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { BudgetInput } from '@spendwise/shared'
import { queryKeys } from '@/lib/query-client'
import { createBudget, deleteBudget, fetchBudgetProgress, updateBudget } from '@/services/budgets'

export function useBudgetProgress() {
  return useQuery({
    queryKey: queryKeys.budgetProgress,
    queryFn: fetchBudgetProgress,
  })
}

export function useCreateBudget() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: BudgetInput) => createBudget(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['budgets'] })
      void client.invalidateQueries({ queryKey: ['analytics'] })
    },
  })
}

export function useUpdateBudget() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: BudgetInput }) => updateBudget(id, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['budgets'] })
      void client.invalidateQueries({ queryKey: ['analytics'] })
    },
  })
}

export function useDeleteBudget() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteBudget(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['budgets'] })
      void client.invalidateQueries({ queryKey: ['analytics'] })
    },
  })
}
