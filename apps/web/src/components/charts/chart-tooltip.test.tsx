import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ChartTooltip } from './chart-tooltip'

describe('ChartTooltip', () => {
  it('renders category names and formatted amounts in ink colours', () => {
    render(
      <ChartTooltip
        active
        showLabel={false}
        valueFormatter={(value) => `Rs ${value.toFixed(0)}`}
        payload={[
          { name: 'Groceries', value: 2500, color: '#047857' },
          { name: 'Rent', value: 30000, color: '#b91c1c' },
        ]}
      />,
    )

    expect(screen.getByText('Groceries')).toBeVisible()
    expect(screen.getByText('Rs 2500')).toHaveClass('text-ink')
    expect(screen.getByText('Rent')).toBeVisible()
    expect(screen.getByText('Rs 30000')).toHaveClass('text-ink')
  })

  it('renders nothing when inactive', () => {
    const { container } = render(<ChartTooltip active={false} payload={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
