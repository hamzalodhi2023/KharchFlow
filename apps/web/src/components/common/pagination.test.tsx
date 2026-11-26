import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Pagination } from './pagination'

describe('Pagination', () => {
  it('reports the visible range and total', () => {
    render(<Pagination page={1} pageSize={20} total={43} onPageChange={vi.fn()} />)
    expect(screen.getByText('Showing 1–20 of 43')).toBeInTheDocument()
  })

  it('disables previous on the first page and next on the last', () => {
    render(<Pagination page={1} pageSize={20} total={20} onPageChange={vi.fn()} />)
    expect(screen.getByLabelText('Previous page')).toBeDisabled()
    expect(screen.getByLabelText('Next page')).toBeDisabled()
  })

  it('advances and rewinds through pages', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(<Pagination page={2} pageSize={10} total={50} onPageChange={onPageChange} />)

    await user.click(screen.getByLabelText('Next page'))
    expect(onPageChange).toHaveBeenCalledWith(3)

    await user.click(screen.getByLabelText('Previous page'))
    expect(onPageChange).toHaveBeenCalledWith(1)

    await user.click(screen.getByRole('button', { name: '5' }))
    expect(onPageChange).toHaveBeenCalledWith(5)
  })

  it('handles an empty result set without dividing by zero', () => {
    render(<Pagination page={1} pageSize={20} total={0} onPageChange={vi.fn()} />)
    expect(screen.getByText('No results')).toBeInTheDocument()
    expect(screen.getByLabelText('Next page')).toBeDisabled()
  })
})
