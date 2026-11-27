import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initPwa } from '@/lib/pwa'
import { InstallAppCard } from './install-app-card'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const CHROME_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const FIREFOX_UA =
  'Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0'

/**
 * `beforeinstallprompt` and `appinstalled` mutate a module-level store, exactly
 * like a real browser, so these tests share it and run in order: unsupported →
 * manual instructions → native prompt → installed.
 */
function useUserAgent(userAgent: string) {
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => userAgent })
}

function fireBeforeInstallPrompt(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn().mockResolvedValue(undefined)
  const event = Object.assign(new Event('beforeinstallprompt'), {
    prompt,
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  })
  act(() => {
    window.dispatchEvent(event)
  })
  return prompt
}

beforeEach(() => {
  initPwa()
})

describe('InstallAppCard', () => {
  it('explains that the browser cannot install web apps', () => {
    useUserAgent(FIREFOX_UA)
    render(<InstallAppCard />)

    expect(screen.getByText(/cannot install web apps/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()
  })

  it('shows Add to Home Screen steps when beforeinstallprompt is unavailable', () => {
    useUserAgent(IPHONE_UA)
    render(<InstallAppCard />)

    expect(screen.getByRole('heading', { name: 'Install app' })).toBeInTheDocument()
    expect(screen.getByText('Add to Home Screen on iPhone or iPad')).toBeInTheDocument()
    expect(screen.getByText(/tap the share button/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()
  })

  it('opens the native prompt and reflects the accepted install', async () => {
    useUserAgent(CHROME_UA)
    const user = userEvent.setup()
    render(<InstallAppCard />)

    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()

    const prompt = fireBeforeInstallPrompt('accepted')
    const installButton = await screen.findByRole('button', { name: 'Install app' })
    await user.click(installButton)

    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByText('Installed')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()
    expect(screen.getByText(/opens in its own window/i)).toBeInTheDocument()
  })

  it('stops offering the button once the app is installed', () => {
    render(<InstallAppCard />)

    expect(screen.getByText('Installed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()
    expect(screen.queryByText(/cannot install web apps/i)).not.toBeInTheDocument()
  })
})
