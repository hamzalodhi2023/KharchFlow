import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TransactionForm } from './transaction-form'

const mutateAsync = vi.fn().mockResolvedValue({})

vi.mock('@/features/accounts/hooks', () => ({
  useAccountBalances: () => ({
    data: [
      {
        account_id: '11111111-1111-4111-8111-111111111111',
        user_id: "u1",
        name: 'Cash',
        account_type: 'cash',
        currency: 'PKR',
        opening_balance: 0,
        current_balance: 1000,
        income_total: 1000,
        expense_total: 0,
        transfer_in_total: 0,
        transfer_out_total: 0,
        transaction_count: 1,
        created_at: '',
        updated_at: '',
      },
      {
        account_id: '22222222-2222-4222-8222-222222222222',
        user_id: "u1",
        name: 'Bank',
        account_type: 'bank',
        currency: 'PKR',
        opening_balance: 0,
        current_balance: 500,
        income_total: 0,
        expense_total: 0,
        transfer_in_total: 0,
        transfer_out_total: 0,
        transaction_count: 0,
        created_at: '',
        updated_at: '',
      },
    ],
  }),
}))

vi.mock('@/features/categories/hooks', () => ({
  useCategories: () => ({
    data: [
      {
        id: '33333333-3333-4333-8333-333333333333',
        user_id: null,
        name: 'Food',
        type: 'expense',
        color: '#F97316',
        icon: 'utensils',
        is_default: true,
        created_at: '',
        updated_at: '',
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        user_id: null,
        name: 'Salary',
        type: 'income',
        color: '#22C55E',
        icon: 'briefcase',
        is_default: true,
        created_at: '',
        updated_at: '',
      },
    ],
  }),
}))

vi.mock('@/hooks/use-currency', () => ({
  useCurrency: () => ({ currency: 'PKR', format: (value: number) => `Rs ${value}` }),
}))

vi.mock('../hooks', () => ({
  useCreateTransaction: () => ({ mutateAsync, isPending: false }),
  useUpdateTransaction: () => ({ mutateAsync, isPending: false }),
  useDeleteTransaction: () => ({ mutateAsync, isPending: false }),
}))

const submitForm = (form: HTMLFormElement) => fireEvent.submit(form)

describe('Transaction Edit Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('edits an existing expense transaction', async () => {
    const transaction = {
      id: 'tx1',
      title: 'Lunch',
      amount: 800,
      type: 'expense' as const,
      account_id: '11111111-1111-4111-8111-111111111111',
      transfer_account_id: null,
      category_id: '33333333-3333-4333-8333-333333333333',
      transaction_date: '2026-01-01',
      payment_method: "cash" as const,
      description: null,
      notes: null,
      created_at: '',
      updated_at: '',
      account: null,
      transfer_account: null,
      category: null,
      user_id: "u1",
    }

    render(<TransactionForm open onClose={vi.fn()} transaction={transaction} />)

    await screen.findByLabelText(/^Title/)
    await screen.findByLabelText(/^Amount \(PKR\)/)
    await screen.findByLabelText(/^Account/)

    // Fill the form
    const titleInput = screen.getByLabelText(/^Title/)
    const amountInput = screen.getByLabelText(/^Amount \(PKR\)/)

    fireEvent.change(titleInput, { target: { value: 'Lunch - Updated' } })
    fireEvent.change(amountInput, { target: { value: '900' } })

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const callArg = mutateAsync.mock.calls[0]![0]
    expect(callArg).toHaveProperty('id', 'tx1')
    expect(callArg).toHaveProperty('input')
    expect(callArg.input).toEqual(
      expect.objectContaining({
        title: 'Lunch - Updated',
        amount: 900,
        type: 'expense',
      })
    )
  })

  it('edits an existing income transaction', async () => {
    const transaction = {
      id: 'tx2',
      title: 'Salary',
      amount: 50000,
      type: 'income' as const,
      account_id: '11111111-1111-4111-8111-111111111111',
      transfer_account_id: null,
      category_id: '44444444-4444-4444-8444-444444444444',
      transaction_date: '2026-01-01',
      payment_method: "bank_transfer" as const,
      description: null,
      notes: null,
      created_at: '',
      updated_at: '',
      account: null,
      transfer_account: null,
      category: null,
      user_id: "u1",
    }

    render(<TransactionForm open onClose={vi.fn()} transaction={transaction} />)

    await screen.findByLabelText(/^Title/)
    await screen.findByLabelText(/^Amount \(PKR\)/)

    const titleInput = screen.getByLabelText(/^Title/)
    const amountInput = screen.getByLabelText(/^Amount \(PKR\)/)

    fireEvent.change(titleInput, { target: { value: 'Salary - Updated' } })
    fireEvent.change(amountInput, { target: { value: '60000' } })

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const callArg = mutateAsync.mock.calls[0]![0]
    expect(callArg).toHaveProperty('id', 'tx2')
    expect(callArg).toHaveProperty('input')
    expect(callArg.input).toEqual(
      expect.objectContaining({
        title: 'Salary - Updated',
        amount: 60000,
        type: 'income',
      })
    )
  })

  it('edits an existing transfer transaction', async () => {
    const transaction = {
      id: 'tx3',
      title: 'Transfer',
      amount: 200,
      type: 'transfer' as const,
      account_id: '11111111-1111-4111-8111-111111111111',
      transfer_account_id: '22222222-2222-4222-8222-222222222222',
      category_id: null,
      transaction_date: '2026-01-01',
      payment_method: null,
      description: null,
      notes: null,
      created_at: '',
      updated_at: '',
      account: null,
      transfer_account: null,
      category: null,
      user_id: "u1",
    }

    render(<TransactionForm open onClose={vi.fn()} transaction={transaction} />)

    await screen.findByLabelText(/^Title/)
    await screen.findByLabelText(/^Amount \(PKR\)/)

    const titleInput = screen.getByLabelText(/^Title/)
    const amountInput = screen.getByLabelText(/^Amount \(PKR\)/)

    fireEvent.change(titleInput, { target: { value: 'Transfer - Updated' } })
    fireEvent.change(amountInput, { target: { value: '300' } })

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const callArg = mutateAsync.mock.calls[0]![0]
    expect(callArg).toHaveProperty('id', 'tx3')
    expect(callArg).toHaveProperty('input')
    expect(callArg.input).toEqual(
      expect.objectContaining({
        title: 'Transfer - Updated',
        amount: 300,
        type: 'transfer',
      })
    )
  })

  it('validates required fields on edit submit', async () => {
    const transaction = {
      id: 'tx4',
      title: 'Test',
      amount: 100,
      type: 'expense' as const,
      account_id: '11111111-1111-4111-8111-111111111111',
      transfer_account_id: null,
      category_id: '33333333-3333-4333-8333-333333333333',
      transaction_date: '2026-01-01',
      payment_method: null,
      description: null,
      notes: null,
      created_at: '',
      updated_at: '',
      account: null,
      transfer_account: null,
      category: null,
      user_id: "u1",
    }

    render(<TransactionForm open onClose={vi.fn()} transaction={transaction} />)

    // Clear required fields
    const titleInput = screen.getByLabelText(/^Title/)
    fireEvent.change(titleInput, { target: { value: '' } })

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    expect(await screen.findByText('Title is required')).toBeInTheDocument()
  })
})