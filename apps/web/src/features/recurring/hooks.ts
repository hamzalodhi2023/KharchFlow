import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { RecurringStatus, RecurringTransactionInput } from '@spendwise/shared'
import { queryKeys } from '@/lib/query-client'
import {
  createRecurringTransaction,
  deleteRecurringTransaction,
  fetchRecurringTransactions,
  setRecurringStatus,
  updateRecurringTransaction,
} from '@/services/recurring'

export function useRecurringTransactions() {
  return useQuery({
    queryKey: queryKeys.recurring,
    queryFn: fetchRecurringTransactions,
    staleTime: 60_000,
  })
}

export function useCreateRecurring() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: RecurringTransactionInput) => createRecurringTransaction(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.recurring })
    },
  })
}

export function useUpdateRecurring() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: RecurringTransactionInput }) =>
      updateRecurringTransaction(id, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.recurring })
    },
  })
}

export function useSetRecurringStatus() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: RecurringStatus }) =>
      setRecurringStatus(id, status),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.recurring })
    },
  })
}

export function useDeleteRecurring() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteRecurringTransaction(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.recurring })
      void client.invalidateQueries({ queryKey: queryKeys.transactions({}) })
    },
  })
}
