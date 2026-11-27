import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DeleteAccountCard } from './delete-account-card'

function setup(onDelete = vi.fn().mockResolvedValue(undefined)) {
  const user = userEvent.setup()
  render(<DeleteAccountCard onDelete={onDelete} />)
  return { user, onDelete }
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Delete my account' }))
}

const confirmButton = () => screen.getByRole('button', { name: 'Delete account permanently' })

describe('DeleteAccountCard', () => {
  it('warns that deletion is permanent and cannot be undone', async () => {
    const { user } = setup()
    await openDialog(user)

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('This action cannot be undone.')).toBeInTheDocument()
    expect(screen.getByText('This is permanent.')).toBeInTheDocument()
  })

  it('requires both the current password and the exact DELETE confirmation', async () => {
    const { user } = setup()
    await openDialog(user)

    const password = screen.getByLabelText(/current password/i)
    const confirmation = screen.getByLabelText('Type DELETE to confirm')

    expect(confirmButton()).toBeDisabled()

    await user.type(password, 'correct horse')
    expect(confirmButton()).toBeDisabled()

    await user.type(confirmation, 'delete')
    expect(confirmButton()).toBeDisabled()

    await user.clear(confirmation)
    await user.type(confirmation, 'DELETE')
    expect(confirmButton()).toBeEnabled()

    await user.clear(password)
    expect(confirmButton()).toBeDisabled()
  })

  it('passes the password to onDelete and closes the dialog on success', async () => {
    const { user, onDelete } = setup()
    await openDialog(user)

    await user.type(screen.getByLabelText(/current password/i), 's3cret-pass')
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE')
    await waitFor(() => expect(confirmButton()).toBeEnabled())
    await user.click(confirmButton())

    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1))
    expect(onDelete).toHaveBeenCalledWith('s3cret-pass')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows a wrong-password failure and stays open', async () => {
    const { user } = setup(
      vi.fn().mockRejectedValue(new Error('Your current password is incorrect.')),
    )
    await openDialog(user)

    await user.type(screen.getByLabelText(/current password/i), 'wrong-pass')
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE')
    await waitFor(() => expect(confirmButton()).toBeEnabled())
    await user.click(confirmButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('Your current password is incorrect.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows a permission failure and stays open', async () => {
    const { user } = setup(
      vi.fn().mockRejectedValue({ code: '42501', message: 'permission denied' }),
    )
    await openDialog(user)

    await user.type(screen.getByLabelText(/current password/i), 's3cret-pass')
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE')
    await waitFor(() => expect(confirmButton()).toBeEnabled())
    await user.click(confirmButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have permission to do that.',
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
