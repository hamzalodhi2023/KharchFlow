import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Bill, BillInput } from '@spendwise/shared'
import { queryKeys } from '@/lib/query-client'
import {
  createBill,
  deleteBill,
  fetchBillsData,
  markBillPaid,
  markBillUnpaid,
  updateBill,
} from '@/services/bills'

export function useBillsData() {
  return useQuery({
    queryKey: queryKeys.bills,
    queryFn: fetchBillsData,
    staleTime: 60_000,
  })
}

export function useCreateBill() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: BillInput) => createBill(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.bills })
    },
  })
}

export function useUpdateBill() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: BillInput }) => updateBill(id, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.bills })
    },
  })
}

export function useDeleteBill() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteBill(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.bills })
    },
  })
}

export function useMarkBillPaid() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (bill: Bill) => markBillPaid(bill, new Date().toISOString().slice(0, 10)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.bills })
    },
  })
}

export function useMarkBillUnpaid() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (bill: Bill) => markBillUnpaid(bill),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.bills })
    },
  })
}
