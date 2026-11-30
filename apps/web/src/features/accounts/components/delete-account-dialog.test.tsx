import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AccountBalance } from '@spendwise/shared'
import { DeleteAccountDialog } from './delete-account-dialog'

function balance(overrides: Partial<AccountBalance> = {}): AccountBalance {
  return {
    account_id: 'acc-1',
    user_id: 'user-1',
    name: 'Cash',
    account_type: 'cash',
    currency: 'PKR',
    opening_balance: 1000,
    opening_date: '2026-01-01',
    current_balance: 800,
    income_total: 0,
    expense_total: 200,
    transfer_in_total: 0,
    transfer_out_total: 0,
    transaction_count: 3,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('DeleteAccountDialog', () => {
  it('shows the account name and linked transaction count', () => {
    render(
      <DeleteAccountDialog
        open
        account={balance()}
        otherAccounts={[balance({ account_id: 'acc-2', name: 'Bank' })]}
        isPending={false}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    )

    expect(screen.getByText('Cash')).toBeInTheDocument()
    expect(screen.getByText(/3 linked transactions/)).toBeInTheDocument()
    expect(screen.getByText(/Keep the history, move it/)).toBeInTheDocument()
    expect(screen.getByText(/Delete the account and its transactions/)).toBeInTheDocument()
  })

  it('moves transactions by default and reports the chosen target', async () => {
    const onConfirm = vi.fn()
    const user = userEvent.setup()

    render(
      <DeleteAccountDialog
        open
        account={balance()}
        otherAccounts={[balance({ account_id: 'acc-2', name: 'Bank' })]}
        isPending={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    expect(onConfirm).toHaveBeenCalledWith('move-transactions', 'acc-2')
  })

  it('requires an explicit confirmation before permanent deletion', async () => {
    const onConfirm = vi.fn()
    const user = userEvent.setup()

    render(
      <DeleteAccountDialog
        open
        account={balance()}
        otherAccounts={[balance({ account_id: 'acc-2', name: 'Bank' })]}
        isPending={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    )

    await user.click(screen.getByRole('radio', { name: /Delete the account and its transactions/ }))

    const confirm = screen.getByRole('button', { name: 'Delete account' })
    expect(confirm).toBeDisabled()

    await user.click(screen.getByRole('checkbox'))
    expect(confirm).toBeEnabled()

    await user.click(confirm)
    expect(onConfirm).toHaveBeenCalledWith('delete-transactions', null)
  })

  it('requires a target account when history should be kept', async () => {
    const user = userEvent.setup()
    render(
      <DeleteAccountDialog
        open
        account={balance()}
        otherAccounts={[]}
        isPending={false}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    )

    // With no other account, keeping history is impossible, so only deletion
    // is offered and still needs the acknowledgement.
    expect(screen.queryByText(/Keep the history, move it/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeEnabled()
  })
})
