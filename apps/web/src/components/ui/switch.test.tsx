import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Switch, SwitchField } from './switch'

describe('Switch', () => {
  it('toggles through a click and reports the next value', async () => {
    const onChange = vi.fn()
    render(<Switch checked={false} onCheckedChange={onChange} label="Lock when I switch away" />)

    await userEvent.click(screen.getByRole('switch', { name: 'Lock when I switch away' }))
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('is inert when disabled', async () => {
    const onChange = vi.fn()
    render(<Switch checked={false} onCheckedChange={onChange} label="Biometrics" disabled />)

    const control = screen.getByRole('switch', { name: 'Biometrics' })
    expect(control).toBeDisabled()
    await userEvent.click(control)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('reflects its checked state for assistive technology', () => {
    render(<Switch checked onCheckedChange={() => undefined} label="Enabled" />)
    expect(screen.getByRole('switch', { name: 'Enabled' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('SwitchField', () => {
  it('toggles from the visible label', async () => {
    const onChange = vi.fn()
    render(
      <SwitchField
        id="lock-on-background"
        checked={false}
        onCheckedChange={onChange}
        label="Lock when I switch away"
        description="Locks when the app goes to the background."
      />,
    )

    await userEvent.click(screen.getByText('Lock when I switch away'))
    expect(onChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('switch', { name: 'Lock when I switch away' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('shows why an unsupported control is disabled', () => {
    render(
      <SwitchField
        id="biometrics"
        checked={false}
        onCheckedChange={() => undefined}
        disabled
        label="Also use fingerprint or face"
        description="Not available on this device."
        note="No platform authenticator."
      />,
    )
    expect(screen.getByText('No platform authenticator.')).toBeVisible()
    expect(screen.getByRole('switch', { name: 'Also use fingerprint or face' })).toBeDisabled()
  })
})
