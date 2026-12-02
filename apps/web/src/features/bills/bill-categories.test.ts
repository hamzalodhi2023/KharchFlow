import { describe, expect, it } from 'vitest'
import type { Category, CategoryType } from '@spendwise/shared'
import { billCategoryOptions } from './bill-categories'

function category(name: string, type: CategoryType, id = name.toLowerCase()): Category {
  return {
    id,
    user_id: null,
    name,
    type,
    color: '#64748B',
    icon: 'circle-ellipsis',
    is_default: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
}

const CATEGORIES: Category[] = [
  category('Food', 'expense'),
  category('Salary', 'income'),
  category('Gifts', 'income'),
  category('Business', 'income'),
  category('Electricity', 'expense'),
  category('Internet', 'expense'),
  category('Bills', 'expense'),
  category('Rent', 'expense'),
]

describe('billCategoryOptions', () => {
  it('excludes every income category', () => {
    const names = billCategoryOptions(CATEGORIES, null).map((option) => option.name)
    expect(names).not.toContain('Salary')
    expect(names).not.toContain('Gifts')
    expect(names).not.toContain('Business')
    expect(names).toEqual(['Electricity', 'Internet', 'Rent', 'Bills', 'Food'])
  })

  it('keeps a bill category that is not an expense category so editing preserves it', () => {
    const options = billCategoryOptions(CATEGORIES, 'salary')
    expect(options.at(-1)?.name).toBe('Salary')
    expect(options.filter((option) => option.id === 'salary')).toHaveLength(1)
  })

  it('does not list the current category twice', () => {
    const options = billCategoryOptions(CATEGORIES, 'electricity')
    expect(options.filter((option) => option.id === 'electricity')).toHaveLength(1)
  })
})
