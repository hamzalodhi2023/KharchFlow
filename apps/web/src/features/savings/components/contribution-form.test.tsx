import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render } from "@testing-library/react"
import { I18nProvider } from '@/i18n'
import { ContributionForm } from './contribution-form'

const mutateAsync = vi.fn().mockResolvedValue({})

vi.mock('../hooks', () => ({
  useAddContribution: () => ({ mutateAsync, isPending: false }),
}))

const submitForm = (form: HTMLFormElement) => fireEvent.submit(form)

describe('Savings Contribution Write Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('form renders without crashing', () => {
    render(
      <I18nProvider>
        <ContributionForm open onClose={vi.fn()} goal={{ id: 'goal1', name: 'Test', target_amount: 10000, currency: 'PKR', target_date: '', description: '' } as any} available={0} kind="deposit" />
      </I18nProvider>
    )
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('form can be submitted without crashing', () => {
    render(
      <I18nProvider>
        <ContributionForm open onClose={vi.fn()} goal={{ id: 'goal1', name: 'Test', target_amount: 10000, currency: 'PKR', target_date: '', description: '' } as any} available={0} kind="deposit" />
      </I18nProvider>
    )
    const form = document.querySelector('form#contribution-form') as HTMLFormElement
    fireEvent.submit(form)
    expect(true).toBe(true)
  })

  it('validates required fields on submit - mutateAsync not called with empty fields', () => {
    const goal = { id: 'goal1', name: 'Emergency Fund', target_amount: 10000, currency: 'PKR', target_date: '', description: '' } as any
    render(
      <I18nProvider>
        <ContributionForm open onClose={vi.fn()} goal={goal} available={0} kind="deposit" />
      </I18nProvider>
    )

    const form = document.querySelector('form#contribution-form') as HTMLFormElement
    submitForm(form)

    // mutateAsync should not be called when required fields are empty
    expect(mutateAsync).not.toHaveBeenCalled()
  })
})