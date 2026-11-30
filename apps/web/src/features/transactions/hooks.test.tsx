import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TransactionInput } from '@spendwise/shared'
import {
  useCreateTransaction,
  useDeleteTransaction,
  useUpdateTransaction,
} from './hooks'

const mocks = vi.hoisted(() => ({
  createTransaction: vi.fn(),
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  invalidateFinancialData: vi.fn(),
  notifyTransactionChange: vi.fn(),
}))

vi.mock('@/services/transactions', () => ({
  createTransaction: mocks.createTransaction,
  updateTransaction: mocks.updateTransaction,
  deleteTransaction: mocks.deleteTransaction,
  fetchTransactions: vi.fn(),
  fetchRecentTransactions: vi.fn(),
}))

vi.mock('@/lib/invalidate', () => ({
  invalidateFinancialData: mocks.invalidateFinancialData,
}))

vi.mock('./transaction-notifications', () => ({
  notifyTransactionChange: mocks.notifyTransactionChange,
}))

const input: TransactionInput = {
  title: 'Lunch',
  amount: 800,
  type: 'expense',
  account_id: '11111111-1111-4111-8111-111111111111',
  transfer_account_id: null,
  category_id: '33333333-3333-4333-8333-333333333333',
  transaction_date: '2026-11-30',
  payment_method: 'cash',
  description: null,
  notes: null,
}

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('transaction mutation notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('notifies once after a transaction is created', async () => {
    mocks.createTransaction.mockResolvedValue({ id: 't1', title: 'Lunch', type: 'expense' })
    const { result } = renderHook(() => useCreateTransaction(), { wrapper })

    await result.current.mutateAsync(input)

    expect(mocks.notifyTransactionChange).toHaveBeenCalledTimes(1)
    expect(mocks.notifyTransactionChange).toHaveBeenCalledWith('created', {
      title: 'Lunch',
      type: 'expense',
    })
    expect(mocks.invalidateFinancialData).toHaveBeenCalledTimes(1)
  })

  it('notifies once after a transaction is updated', async () => {
    mocks.updateTransaction.mockResolvedValue({ id: 't1', title: 'Lunch', type: 'expense' })
    const { result } = renderHook(() => useUpdateTransaction(), { wrapper })

    await result.current.mutateAsync({ id: 't1', input })

    expect(mocks.notifyTransactionChange).toHaveBeenCalledTimes(1)
    expect(mocks.notifyTransactionChange).toHaveBeenCalledWith('updated', {
      title: 'Lunch',
      type: 'expense',
    })
    expect(mocks.invalidateFinancialData).toHaveBeenCalledTimes(1)
  })

  it('notifies once after a transaction is deleted', async () => {
    mocks.deleteTransaction.mockResolvedValue(undefined)
    const { result } = renderHook(() => useDeleteTransaction(), { wrapper })

    await result.current.mutateAsync('t1')

    expect(mocks.notifyTransactionChange).toHaveBeenCalledTimes(1)
    expect(mocks.notifyTransactionChange).toHaveBeenCalledWith('deleted', {})
    expect(mocks.invalidateFinancialData).toHaveBeenCalledTimes(1)
  })

  it('does not notify when a transaction write fails', async () => {
    mocks.createTransaction.mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useCreateTransaction(), { wrapper })

    await expect(result.current.mutateAsync(input)).rejects.toThrow('offline')

    expect(mocks.notifyTransactionChange).not.toHaveBeenCalled()
  })
})
