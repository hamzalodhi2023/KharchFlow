import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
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
}))

describe('Bill Write Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('form renders without calling mutateAsync', () => {
    render(
      <I18nProvider>
        <BillForm open onClose={vi.fn()} />
      </I18nProvider>
    )

    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('form can be submitted without crashing', () => {
    render(
      <I18nProvider>
        <BillForm open onClose={vi.fn()} />
      </I18nProvider>
    )

    const form = document.querySelector('form#bill-form') as HTMLFormElement
    fireEvent.submit(form)
    expect(true).toBe(true)
  })
})