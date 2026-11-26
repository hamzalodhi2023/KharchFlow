import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AccountInput } from '@spendwise/shared'
import { invalidateFinancialData } from '@/lib/invalidate'
import { queryKeys } from '@/lib/query-client'
import { createAccount, deleteAccount, fetchAccountBalances, updateAccount } from '@/services/accounts'

export function useAccountBalances() {
  return useQuery({
    queryKey: queryKeys.accountBalances,
    queryFn: fetchAccountBalances,
  })
}

export function useCreateAccount() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: AccountInput) => createAccount(input),
    onSuccess: () => invalidateFinancialData(client),
  })
}

export function useUpdateAccount() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AccountInput }) => updateAccount(id, input),
    onSuccess: () => invalidateFinancialData(client),
  })
}

export function useDeleteAccount() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteAccount(id),
    onSuccess: () => invalidateFinancialData(client),
  })
}
