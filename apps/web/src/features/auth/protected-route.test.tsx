import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './protected-route'

const authState = vi.hoisted(() => ({ status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading' }))

vi.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ status: authState.status, session: null, user: null }),
}))

function renderDashboard() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<div>Dashboard content</div>} />
        </Route>
        <Route path="/sign-in" element={<div>Sign in page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  it('redirects anonymous visitors to sign in', () => {
    authState.status = 'anonymous'
    renderDashboard()
    expect(screen.getByText('Sign in page')).toBeInTheDocument()
    expect(screen.queryByText('Dashboard content')).not.toBeInTheDocument()
  })

  it('renders the protected page for an authenticated user', () => {
    authState.status = 'authenticated'
    renderDashboard()
    expect(screen.getByText('Dashboard content')).toBeInTheDocument()
  })

  it('shows a session check instead of flashing the redirect', () => {
    authState.status = 'loading'
    renderDashboard()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.queryByText('Sign in page')).not.toBeInTheDocument()
  })
})
