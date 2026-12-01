import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/i18n'
import { AuthCallbackPage } from './auth-callback-page'

const mocks = vi.hoisted(() => ({
  status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading',
  resend: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  initialAuthHashParams: new URLSearchParams(),
  supabase: { auth: { exchangeCodeForSession: vi.fn() } },
}))
vi.mock('../auth-context', () => ({ useAuth: () => ({ status: mocks.status }) }))
vi.mock('../api', () => ({ resendConfirmation: mocks.resend }))

function renderAt(url: string) {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/dashboard" element={<div>Dashboard page</div>} />
          <Route path="/transactions" element={<div>Transactions page</div>} />
          <Route path="/reset-password" element={<div>Reset password page</div>} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  )
}

describe('AuthCallbackPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.status = 'anonymous'
    mocks.resend.mockResolvedValue(undefined)
  })

  it('explains an expired link and offers a resend instead of a dead end', async () => {
    renderAt(
      '/auth/callback?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    )

    expect(await screen.findByText(/expired or was already used/i)).toBeVisible()
    expect(screen.getByText('Request a new confirmation email')).toBeVisible()

    const button = screen.getByRole('button', { name: 'Resend confirmation email' })
    expect(button).toBeDisabled()

    await userEvent.type(screen.getByRole('textbox', { name: 'Email address' }), 'user@example.com')
    await userEvent.click(button)

    await waitFor(() => expect(mocks.resend).toHaveBeenCalledWith('user@example.com'))
    expect(await screen.findByText('A new link is on its way')).toBeVisible()
  })

  it('shows the expired message even when a session already exists', async () => {
    mocks.status = 'authenticated'
    renderAt('/auth/callback?error_code=otp_expired')

    expect(await screen.findByText(/expired or was already used/i)).toBeVisible()
    expect(screen.queryByText('Dashboard page')).not.toBeInTheDocument()
  })

  it('redirects a verified user to the safe in-app next path', async () => {
    mocks.status = 'authenticated'
    renderAt('/auth/callback?next=/transactions')

    expect(await screen.findByText('Transactions page')).toBeVisible()
  })

  it('ignores an external next path and falls back to the dashboard', async () => {
    mocks.status = 'authenticated'
    renderAt(`/auth/callback?next=${encodeURIComponent('https://evil.example')}`)

    expect(await screen.findByText('Dashboard page')).toBeVisible()
  })

  it('sends recovery links to the password reset form', async () => {
    mocks.status = 'authenticated'
    renderAt('/auth/callback?type=recovery')

    expect(await screen.findByText('Reset password page')).toBeVisible()
  })
})
