import type { Category } from '@spendwise/shared'

/**
 * Expense category names that are typically used for bills. They are listed
 * first in the bill form so the common choices are easy to find; the list is
 * only an ordering hint, it never creates categories.
 */
export const BILL_CATEGORY_NAMES = [
  'Electricity',
  'Gas',
  'Water',
  'Internet',
  'Rent',
  'Mobile',
  'Insurance',
  'Subscriptions',
  'Loan Installment',
  'Other Bills',
  'Bills',
] as const

const billNameRank = new Map(
  BILL_CATEGORY_NAMES.map((name, index) => [name.toLowerCase(), index] as const),
)

function rank(category: Category): number {
  return billNameRank.get(category.name.trim().toLowerCase()) ?? Number.MAX_SAFE_INTEGER
}

/**
 * Category options for a bill: expense categories only, so income categories
 * (Salary, Gifts, Business…) never show up. Bill-specific names come first.
 *
 * A bill that already points at a category outside that set (for example an
 * older bill linked to an income category) keeps its current option, so
 * editing the bill never silently clears or changes its stored category.
 */
export function billCategoryOptions(
  categories: readonly Category[],
  currentCategoryId: string | null | undefined,
): Category[] {
  const options = categories
    .filter((category) => category.type === 'expense')
    .sort(
      (left, right) =>
        rank(left) - rank(right) || left.name.localeCompare(right.name) || left.id.localeCompare(right.id),
    )

  if (currentCategoryId && !options.some((category) => category.id === currentCategoryId)) {
    const current = categories.find((category) => category.id === currentCategoryId)
    if (current) options.push(current)
  }

  return options
}
