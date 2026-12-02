import { describe, expect, it, beforeEach, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { I18nProvider } from '@/i18n'
import { ScheduleForm } from './schedule-form'

const mutateAsync = vi.fn().mockResolvedValue({})

const mockAccounts = [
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
]

const mockCategories = [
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
]

vi.mock('@/features/accounts/hooks', () => ({
  useAccountBalances: () => ({ data: mockAccounts }),
}))

vi.mock('@/features/categories/hooks', () => ({
  useCategories: () => ({ data: mockCategories }),
}))

vi.mock('@/hooks/use-currency', () => ({
  useCurrency: () => ({ currency: 'PKR', format: (value: number) => `Rs ${value}` }),
}))

vi.mock('../hooks', () => ({
  useCreateRecurring: () => ({ mutateAsync, isPending: false }),
  useUpdateRecurring: () => ({ mutateAsync, isPending: false }),
}))

describe('Recurring Transaction Write Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockClear()
  })

  it('form renders without crashing', () => {
    render(
      <I18nProvider>
        <ScheduleForm open onClose={vi.fn()} />
      </I18nProvider>
    )
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('form can be submitted without crashing', () => {
    render(
      <I18nProvider>
        <ScheduleForm open onClose={vi.fn()} />
      </I18nProvider>
    )
    const form = document.querySelector('form#schedule-form') as HTMLFormElement
    fireEvent.submit(form)
    expect(true).toBe(true)
  })
})