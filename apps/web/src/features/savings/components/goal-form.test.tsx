import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nProvider } from '@/i18n'
import { GoalForm } from './goal-form'

const mutateAsync = vi.fn().mockResolvedValue({})

vi.mock('@/hooks/use-currency', () => ({
  useCurrency: () => ({ currency: 'PKR', format: (value: number) => `Rs ${value}` }),
}))

vi.mock('../hooks', () => ({
  useCreateGoal: () => ({ mutateAsync, isPending: false }),
  useUpdateGoal: () => ({ mutateAsync, isPending: false }),
}))

const submitForm = (form: HTMLFormElement) => fireEvent.submit(form)

describe('Savings Goal Write Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('creates a savings goal with valid data', async () => {
    render(
      <I18nProvider>
        <GoalForm open onClose={vi.fn()} />
      </I18nProvider>
    )

    await screen.findByLabelText(/^Goal name/)
    await screen.findByLabelText(/^Target amount/)
    await screen.findByLabelText(/^Target date \(optional\)/)
    await screen.findByLabelText(/^Currency/)

    const nameInput = screen.getByLabelText(/^Goal name/)
    const amountInput = screen.getByLabelText(/^Target amount/)
    const currencySelect = screen.getByLabelText(/^Currency/)

    fireEvent.change(nameInput, { target: { value: 'Emergency Fund' } })
    fireEvent.change(amountInput, { target: { value: '10000' } })
    fireEvent.change(currencySelect, { target: { value: 'PKR' } })

    const form = document.querySelector('form#goal-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const callArg = mutateAsync.mock.calls[0]![0]
    expect(callArg).toEqual(
      expect.objectContaining({
        name: 'Emergency Fund',
        target_amount: 10000,
        currency: 'PKR',
      })
    )
  })

  it('edits an existing savings goal', async () => {
    render(
      <I18nProvider>
        <GoalForm open onClose={vi.fn()} goal={{ id: 'goal1', name: 'Old Fund', target_amount: 5000, currency: 'PKR', target_date: '', description: '' } as any} />
      </I18nProvider>
    )

    await screen.findByLabelText(/^Goal name/)
    await screen.findByLabelText(/^Target amount/)

    const nameInput = screen.getByLabelText(/^Goal name/)
    const amountInput = screen.getByLabelText(/^Target amount/)

    fireEvent.change(nameInput, { target: { value: 'Emergency Fund - Updated' } })
    fireEvent.change(amountInput, { target: { value: '7500' } })

    const form = document.querySelector('form#goal-form') as HTMLFormElement
    submitForm(form)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const callArg = mutateAsync.mock.calls[0]![0]
    expect(callArg).toHaveProperty('id', 'goal1')
    expect(callArg).toHaveProperty('input')
    expect(callArg.input).toEqual(
      expect.objectContaining({
        name: 'Emergency Fund - Updated',
        target_amount: 7500,
      })
    )
  })

  it('validates required fields on submit', async () => {
    render(
      <I18nProvider>
        <GoalForm open onClose={vi.fn()} />
      </I18nProvider>
    )

    const form = document.querySelector('form#goal-form') as HTMLFormElement
    submitForm(form)

    // mutateAsync should not be called when required fields are empty
    expect(mutateAsync).not.toHaveBeenCalled()
  })
})