import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  GoalStatus,
  SavingsContributionInput,
  SavingsGoalInput,
} from '@spendwise/shared'
import { queryKeys } from '@/lib/query-client'
import {
  addSavingsContribution,
  createSavingsGoal,
  deleteSavingsContribution,
  deleteSavingsGoal,
  fetchSavingsData,
  setSavingsGoalStatus,
  updateSavingsGoal,
} from '@/services/savings'

export function useSavingsData() {
  return useQuery({
    queryKey: queryKeys.savings,
    queryFn: fetchSavingsData,
    staleTime: 60_000,
  })
}

export function useCreateGoal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: SavingsGoalInput) => createSavingsGoal(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.savings })
    },
  })
}

export function useUpdateGoal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: SavingsGoalInput }) =>
      updateSavingsGoal(id, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.savings })
    },
  })
}

export function useGoalStatus() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: GoalStatus }) =>
      setSavingsGoalStatus(id, status),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.savings })
    },
  })
}

export function useDeleteGoal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteSavingsGoal(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.savings })
    },
  })
}

export function useAddContribution() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: SavingsContributionInput) => addSavingsContribution(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.savings })
    },
  })
}

export function useDeleteContribution() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteSavingsContribution(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.savings })
    },
  })
}
