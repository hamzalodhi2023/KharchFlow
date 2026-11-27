import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@/app/providers/theme-provider'
import { ThemeToggle } from './theme-toggle'

describe('ThemeToggle', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.classList.remove('dark')
    document.documentElement.removeAttribute('data-theme')
  })

  it('switches to the classic dark palette and persists the choice', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: /switch to dark theme/i }))

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.dataset.theme).toBe('classic-dark')
    expect(window.localStorage.getItem('spendwise-theme')).toBe('classic-dark')
    expect(screen.getByRole('button', { name: /switch to light theme/i })).toBeInTheDocument()
  })

  it('toggles back to light', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: /switch to dark theme/i }))
    await user.click(screen.getByRole('button', { name: /switch to light theme/i }))

    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.dataset.theme).toBe('classic-light')
    expect(window.localStorage.getItem('spendwise-theme')).toBe('classic-light')
  })

  it('restores the last palette used in each mode', async () => {
    window.localStorage.setItem('spendwise-theme', 'ocean-blue')
    window.localStorage.setItem('spendwise-theme-light', 'ocean-blue')
    window.localStorage.setItem('spendwise-theme-dark', 'graphite')

    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    )

    expect(document.documentElement.dataset.theme).toBe('ocean-blue')

    await user.click(screen.getByRole('button', { name: /switch to dark theme/i }))
    expect(document.documentElement.dataset.theme).toBe('graphite')

    await user.click(screen.getByRole('button', { name: /switch to light theme/i }))
    expect(document.documentElement.dataset.theme).toBe('ocean-blue')
  })
})
