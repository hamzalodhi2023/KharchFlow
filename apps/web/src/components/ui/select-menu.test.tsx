import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SelectMenu } from './select-menu'

afterEach(cleanup)

const options = [
  { value: 'expense', label: 'Expenses' },
  { value: 'income', label: 'Income' },
] as const

describe('SelectMenu', () => {
  it('is a closed listbox trigger with the current value', () => {
    render(<SelectMenu label="Breakdown" value="expense" options={options} onChange={() => {}} />)
    const trigger = screen.getByRole('button', { name: /Breakdown/ })
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveTextContent('Expenses')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('opens, exposes options and reports the chosen value', async () => {
    const onChange = vi.fn()
    render(<SelectMenu label="Breakdown" value="expense" options={options} onChange={onChange} />)

    await userEvent.click(screen.getByRole('button', { name: /Breakdown/ }))
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(screen.getByRole('option', { name: 'Expenses' })).toHaveAttribute('aria-selected', 'true')

    await userEvent.click(screen.getByRole('option', { name: 'Income' }))
    expect(onChange).toHaveBeenCalledWith('income')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('closes on Escape and keeps focus on the trigger', async () => {
    render(<SelectMenu label="Trend" value="6" options={[{ value: '6', label: '6 months' }]} onChange={() => {}} />)
    const trigger = screen.getByRole('button', { name: /Trend/ })
    await userEvent.click(trigger)
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('supports keyboard selection with the arrow keys and Enter', async () => {
    const onChange = vi.fn()
    render(<SelectMenu label="Breakdown" value="expense" options={options} onChange={onChange} />)

    const trigger = screen.getByRole('button', { name: /Breakdown/ })
    trigger.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledWith('income')
  })
})
