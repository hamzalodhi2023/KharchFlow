import type { QueryClient } from '@tanstack/react-query'

/**
 * A single transaction touches balances, budgets and analytics, so every money
 * mutation invalidates the same financial families.
 */
export function invalidateFinancialData(client: QueryClient): void {
  for (const key of [['accounts'], ['transactions'], ['budgets'], ['analytics']] as const) {
    void client.invalidateQueries({ queryKey: key })
  }
}
