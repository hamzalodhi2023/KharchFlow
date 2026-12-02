import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BudgetForm } from './budget-form'

const mutateAsync = vi.fn().mockResolvedValue({})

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
    ],
  }),
}))

vi.mock('@/hooks/use-currency', () => ({
  useCurrency: () => ({ currency: 'PKR', format: (value: number) => `Rs ${value}` }),
}))

vi.mock('../hooks', () => ({
  useCreateBudget: () => ({ mutateAsync, isPending: false }),
  useUpdateBudget: () => ({ mutateAsync, isPending: false }),
}))

const submitForm = (form: HTMLFormElement) => fireEvent.submit(form)

describe('Budget Write Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('creates a monthly budget with valid data', async () => {
    render(<BudgetForm open onClose={vi.fn()} />)

    await screen.findByLabelText(/^Budget name/)
    await screen.findByLabelText(/^Limit \(PKR\)/)

    const nameInput = screen.getByLabelText(/^Budget name/)
    const amountInput = screen.getByLabelText(/^Limit \(PKR\)/)

    fireEvent.change(nameInput, { target: { value: 'Groceries' } })
    fireEvent.change(amountInput, { target: { value: '5000' } })

    const form = document.querySelector('form#budget-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Groceries',
        amount: 5000,
        period: 'monthly',
      })
    )
  })

  it('validates required fields on submit', async () => {
    render(<BudgetForm open onClose={vi.fn()} />)

    const form = document.querySelector('form#budget-form') as HTMLFormElement
    submitForm(form)

    expect(await screen.findByText(/Budget name is required/)).toBeInTheDocument()
  })
})