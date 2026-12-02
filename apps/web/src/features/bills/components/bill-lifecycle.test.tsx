import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nProvider } from '@/i18n'
import { BillForm } from './bill-form'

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
  useCreateBill: () => ({ mutateAsync, isPending: false }),
  useUpdateBill: () => ({ mutateAsync, isPending: false }),
  useDeleteBill: () => ({ mutateAsync, isPending: false }),
  useMarkBillPaid: () => ({ mutateAsync, isPending: false }),
  useMarkBillUnpaid: () => ({ mutateAsync, isPending: false }),
}))

const submitForm = (form: HTMLFormElement) => fireEvent.submit(form)

describe('Bill Lifecycle Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('creates a bill with name + amount + due date + frequency', async () => {
    render(
      <I18nProvider>
        <BillForm open onClose={vi.fn()} />
      </I18nProvider>
    )

    await screen.findByLabelText(/^Bill name/)
    await screen.findByLabelText(/^Amount \(optional\)/)
    await screen.findByLabelText(/^Due date/)
    await screen.findByLabelText(/^Repeats/)

    const nameInput = screen.getByLabelText(/^Bill name/)
    const amountInput = screen.getByLabelText(/^Amount \(optional\)/)
    const dueDateInput = screen.getByLabelText(/^Due date/)
    const frequencySelect = screen.getByLabelText(/^Repeats/)

    fireEvent.change(nameInput, { target: { value: 'Internet bill' } })
    fireEvent.change(amountInput, { target: { value: '150' } })
    fireEvent.change(dueDateInput, { target: { value: '2026-01-15' } })
    fireEvent.change(frequencySelect, { target: { value: 'once' } })

    const form = document.querySelector('form#bill-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const callArg = mutateAsync.mock.calls[0]![0]
    expect(callArg).toEqual(
      expect.objectContaining({
        name: 'Internet bill',
        amount: 150,
        due_date: '2026-01-15',
        frequency: 'once',
      })
    )
  })

  it('edits an existing bill', async () => {
    render(
      <I18nProvider>
        <BillForm open onClose={vi.fn()} bill={{ id: 'bill1', name: 'Old bill', amount: 100, due_date: '2026-01-01', frequency: 'once', category_id: '33333333-3333-4333-8333-333333333333', currency: 'PKR', reminder_days_before: 3, notes: '' } as any} />
      </I18nProvider>
    )

    await screen.findByLabelText(/^Bill name/)
    await screen.findByLabelText(/^Amount \(optional\)/)
    await screen.findByLabelText(/^Due date/)

    const nameInput = screen.getByLabelText(/^Bill name/)
    const amountInput = screen.getByLabelText(/^Amount \(optional\)/)
    const dueDateInput = screen.getByLabelText(/^Due date/)

    fireEvent.change(nameInput, { target: { value: 'Updated bill' } })
    fireEvent.change(amountInput, { target: { value: '200' } })
    fireEvent.change(dueDateInput, { target: { value: '2026-02-15' } })

    const form = document.querySelector('form#bill-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const callArg = mutateAsync.mock.calls[0]![0]
    expect(callArg).toHaveProperty('id', 'bill1')
    expect(callArg).toHaveProperty('input')
    expect(callArg.input).toEqual(
      expect.objectContaining({
        name: 'Updated bill',
        amount: 200,
      })
    )
  })

  it('form does not call mutateAsync when submitted with empty required fields', async () => {
    render(
      <I18nProvider>
        <BillForm open onClose={vi.fn()} />
      </I18nProvider>
    )

    const form = document.querySelector('form#bill-form') as HTMLFormElement
    submitForm(form)

    // mutateAsync should not be called when form has validation errors
    expect(mutateAsync).not.toHaveBeenCalled()
  })
})