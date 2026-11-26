import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  useCurrency: () => ({ currency: 'PKR', format: (value: number) => `Rs ${value}`, formatCompact: (value: number) => `Rs ${value}` }),
}))

vi.mock('../hooks', () => ({
  useCreateTransaction: () => ({ mutateAsync, isPending: false }),
  useUpdateTransaction: () => ({ mutateAsync, isPending: false }),
}))

function submit() {
  const form = document.querySelector('form#transaction-form') as HTMLFormElement
  fireEvent.submit(form)
}

describe('TransactionForm', () => {
  it('blocks an incomplete expense and explains what is missing', async () => {
    render(<TransactionForm open onClose={vi.fn()} />)

    submit()

    expect(await screen.findByText('Title is required')).toBeInTheDocument()
    expect(await screen.findByText('Amount must be greater than zero')).toBeInTheDocument()
    expect(await screen.findByText('Choose a category')).toBeInTheDocument()
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('requires a destination account for a transfer', async () => {
    const user = userEvent.setup()
    render(<TransactionForm open onClose={vi.fn()} />)

    await user.click(screen.getByText('Transfer'))
    await user.type(screen.getByLabelText(/^Title/), 'Move to savings')
    await user.type(screen.getByLabelText(/^Amount/), '200')

    submit()

    expect(await screen.findByText('Choose a destination account')).toBeInTheDocument()
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('submits a valid expense with the expected payload', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<TransactionForm open onClose={onClose} />)

    await user.type(screen.getByLabelText(/^Title/), 'Lunch')
    await user.type(screen.getByLabelText(/^Amount/), '800')
    await user.selectOptions(screen.getByLabelText(/^Category/), '33333333-3333-4333-8333-333333333333')

    submit()

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Lunch',
        amount: 800,
        type: 'expense',
        category_id: '33333333-3333-4333-8333-333333333333',
        transfer_account_id: null,
      }),
    )
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})
