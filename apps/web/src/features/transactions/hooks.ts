import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TransactionFilterInput, TransactionInput } from '@spendwise/shared'
import { invalidateFinancialData } from '@/lib/invalidate'
import { queryKeys } from '@/lib/query-client'
import {
  createTransaction,
  deleteTransaction,
  fetchRecentTransactions,
  fetchTransactions,
  updateTransaction,
} from '@/services/transactions'
import { notifyTransactionChange } from './transaction-notifications'

export function useTransactions(filters: TransactionFilterInput) {
  return useQuery({
    queryKey: queryKeys.transactions(filters as unknown as Record<string, unknown>),
    queryFn: () => fetchTransactions(filters),
    // Keeps the table on screen while a new page or filter loads.
    placeholderData: keepPreviousData,
  })
}

export function useRecentTransactions(limit = 5) {
  return useQuery({
    queryKey: [...queryKeys.recentTransactions, limit],
    queryFn: () => fetchRecentTransactions(limit),
  })
}

export function useCreateTransaction() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: TransactionInput) => createTransaction(input),
    onSuccess: (transaction) => {
      invalidateFinancialData(client)
      notifyTransactionChange('created', { title: transaction.title, type: transaction.type })
    },
  })
}

export function useUpdateTransaction() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: TransactionInput }) =>
      updateTransaction(id, input),
    onSuccess: (transaction) => {
      invalidateFinancialData(client)
      notifyTransactionChange('updated', { title: transaction.title, type: transaction.type })
    },
  })
}

export function useDeleteTransaction() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteTransaction(id),
    onSuccess: () => {
      invalidateFinancialData(client)
      notifyTransactionChange('deleted', {})
    },
  })
}
