import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TransactionForm } from './transaction-form'

const mutateAsync = vi.fn().mockResolvedValue({})

vi.mock('@/features/accounts/hooks', () => ({
  useAccountBalances: () => ({
    data: [
      {
        account_id: '11111111-1111-4111-8111-111111111111',
        user_id: 'u1',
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
        user_id: 'u1',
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
}))

const submitForm = (form: HTMLFormElement) => fireEvent.submit(form)

describe('Transaction Write Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('creates an expense transaction with valid data', async () => {
    render(<TransactionForm open onClose={vi.fn()} />)

    await screen.findByLabelText(/^Title/)
    await screen.findByLabelText(/^Amount \(PKR\)/)

    const titleInput = screen.getByLabelText(/^Title/)
    const amountInput = screen.getByLabelText(/^Amount \(PKR\)/)

    fireEvent.change(titleInput, { target: { value: 'Lunch' } })
    fireEvent.change(amountInput, { target: { value: '800' } })

    const categorySelect = screen.getByLabelText(/^Category/)
    fireEvent.change(categorySelect, { target: { value: '33333333-3333-4333-8333-333333333333' } })

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Lunch',
        amount: 800,
        type: 'expense',
        category_id: '33333333-3333-4333-8333-333333333333',
      })
    )
  })

  it('creates an income transaction', async () => {
    render(<TransactionForm open onClose={vi.fn()} />)

    await screen.findByLabelText(/^Title/)
    await screen.findByLabelText(/^Amount \(PKR\)/)

    const titleInput = screen.getByLabelText(/^Title/)
    const amountInput = screen.getByLabelText(/^Amount \(PKR\)/)

    fireEvent.change(titleInput, { target: { value: 'Salary' } })
    fireEvent.change(amountInput, { target: { value: '50000' } })

    // Switch type to income first by clicking the label
    const incomeRadio = screen.getByText('Income')
    fireEvent.click(incomeRadio)

    // Now category should show income categories
    const categorySelect = screen.getByLabelText(/^Category/)
    fireEvent.change(categorySelect, { target: { value: '44444444-4444-4444-8444-444444444444' } })

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Salary',
        amount: 50000,
        type: 'income',
        category_id: '44444444-4444-4444-8444-444444444444',
      })
    )
  })

  it('creates a transfer between accounts', async () => {
    render(<TransactionForm open onClose={vi.fn()} />)

    await screen.findByLabelText(/^Title/)
    await screen.findByLabelText(/^Amount \(PKR\)/)

    const titleInput = screen.getByLabelText(/^Title/)
    const amountInput = screen.getByLabelText(/^Amount \(PKR\)/)

    fireEvent.change(titleInput, { target: { value: 'Move to savings' } })
    fireEvent.change(amountInput, { target: { value: '200' } })

    // Switch to transfer type
    const transferRadio = screen.getByText('Transfer')
    fireEvent.click(transferRadio)

    // Select destination account
    const toAccountSelect = screen.getByLabelText(/^To account/)
    fireEvent.change(toAccountSelect, { target: { value: '22222222-2222-4222-8222-222222222222' } })

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Move to savings',
        amount: 200,
        type: 'transfer',
        transfer_account_id: '22222222-2222-4222-8222-222222222222',
      })
    )
  })

  it('validates required fields on submit', async () => {
    render(<TransactionForm open onClose={vi.fn()} />)

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    expect(await screen.findByText('Title is required')).toBeInTheDocument()
    expect(await screen.findByText('Amount must be greater than zero')).toBeInTheDocument()
    expect(await screen.findByText('Choose a category')).toBeInTheDocument()
  })

  it('validates transfer requires destination account', async () => {
    render(<TransactionForm open onClose={vi.fn()} />)

    await screen.findByLabelText(/^Title/)
    await screen.findByLabelText(/^Amount \(PKR\)/)

    const titleInput = screen.getByLabelText(/^Title/)
    const amountInput = screen.getByLabelText(/^Amount \(PKR\)/)

    fireEvent.change(titleInput, { target: { value: 'Move to savings' } })
    fireEvent.change(amountInput, { target: { value: '200' } })

    // Switch to transfer type
    const transferRadio = screen.getByText('Transfer')
    fireEvent.click(transferRadio)

    const form = document.querySelector('form#transaction-form') as HTMLFormElement
    submitForm(form)

    expect(await screen.findByText('Choose a destination account')).toBeInTheDocument()
  })
})