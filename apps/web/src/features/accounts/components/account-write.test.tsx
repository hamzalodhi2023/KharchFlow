import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AccountForm } from './account-form'

const mutateAsync = vi.fn().mockResolvedValue({})

vi.mock('@/hooks/use-currency', () => ({
  useCurrency: () => ({ currency: 'PKR', format: (value: number) => `Rs ${value}` }),
}))

vi.mock('../hooks', () => ({
  useCreateAccount: () => ({ mutateAsync, isPending: false }),
  useUpdateAccount: () => ({ mutateAsync, isPending: false }),
}))

const submitForm = (form: HTMLFormElement) => fireEvent.submit(form)

describe('Account Write Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('creates a cash account with valid data', async () => {
    render(<AccountForm open onClose={vi.fn()} />)

    await screen.findByLabelText(/^Account name/)
    await screen.findByLabelText(/^Opening balance/)

    const nameInput = screen.getByLabelText(/^Account name/)
    const balanceInput = screen.getByLabelText(/^Opening balance/)

    fireEvent.change(nameInput, { target: { value: 'Cash' } })
    fireEvent.change(balanceInput, { target: { value: '1000' } })

    const form = document.querySelector('form#account-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Cash',
        account_type: 'cash',
        currency: 'PKR',
        opening_balance: 1000,
      })
    )
  })

  it('creates a bank account', async () => {
    render(<AccountForm open onClose={vi.fn()} />)

    await screen.findByLabelText(/^Account name/)
    await screen.findByLabelText(/^Opening balance/)

    const nameInput = screen.getByLabelText(/^Account name/)
    const balanceInput = screen.getByLabelText(/^Opening balance/)

    fireEvent.change(nameInput, { target: { value: 'Bank' } })
    fireEvent.change(balanceInput, { target: { value: '5000' } })

    // Change account type to bank
    const typeSelect = screen.getByLabelText(/^Account type/)
    fireEvent.change(typeSelect, { target: { value: 'bank' } })

    const form = document.querySelector('form#account-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Bank',
        account_type: 'bank',
        currency: 'PKR',
        opening_balance: 5000,
      })
    )
  })

  it('validates required fields on submit', async () => {
    render(<AccountForm open onClose={vi.fn()} />)

    const form = document.querySelector('form#account-form') as HTMLFormElement
    submitForm(form)

    expect(await screen.findByText('Account name is required')).toBeInTheDocument()
  })
})