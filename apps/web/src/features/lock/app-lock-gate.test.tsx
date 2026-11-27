import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { enableAppLock, lockNow, resetAppLockStateForTests, unlockNow } from '@/lib/app-lock'
import { AppLockGate } from './app-lock-gate'

function renderGate() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AppLockGate>
          <div>Protected balance 245300</div>
        </AppLockGate>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AppLockGate', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetAppLockStateForTests()
  })

  afterEach(() => {
    unlockNow()
    resetAppLockStateForTests()
  })

  it('renders the app normally when no lock is configured', () => {
    renderGate()
    expect(screen.getByText('Protected balance 245300')).toBeInTheDocument()
    expect(screen.queryByText(/spendwise is locked/i)).not.toBeInTheDocument()
  })

  it('replaces protected content with the lock screen while locked', async () => {
    await enableAppLock('246810')
    lockNow()

    renderGate()

    expect(screen.getByText(/spendwise is locked/i)).toBeInTheDocument()
    // Unmounted, not merely covered: the markup must not be in the document.
    expect(screen.queryByText('Protected balance 245300')).not.toBeInTheDocument()
  })

  it('brings the app back only after a successful unlock', async () => {
    await enableAppLock('246810')
    lockNow()
    renderGate()

    expect(screen.queryByText('Protected balance 245300')).not.toBeInTheDocument()

    act(() => unlockNow())

    expect(screen.getByText('Protected balance 245300')).toBeInTheDocument()
    expect(screen.queryByText(/spendwise is locked/i)).not.toBeInTheDocument()
  })

  it('offers a PIN field and no biometric button when no authenticator is enrolled', async () => {
    await enableAppLock('246810')
    lockNow()
    renderGate()

    expect(screen.getByLabelText('PIN')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /fingerprint or face/i })).not.toBeInTheDocument()
  })
})
