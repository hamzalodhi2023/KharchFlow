import { QueryClient } from '@tanstack/react-query'

/**
 * Server state is the source of truth. Queries refetch on window focus so a
 * balance changed in another tab is not stale for long, while mutations
 * invalidate the keys they touch.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => {
        const message = error instanceof Error ? error.message : String(error)
        if (/JWT|session|permission denied|row-level security/i.test(message)) return false
        return failureCount < 2
      },
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: 0,
    },
  },
})

export const queryKeys = {
  profile: (userId: string) => ['profile', userId] as const,
  accounts: ['accounts'] as const,
  accountBalances: ['accounts', 'balances'] as const,
  categories: ['categories'] as const,
  transactions: (filters: Record<string, unknown>) => ['transactions', filters] as const,
  recentTransactions: ['transactions', 'recent'] as const,
  transactionOptions: ['transactions', 'options'] as const,
  budgets: ['budgets'] as const,
  budgetProgress: ['budgets', 'progress'] as const,
  recurring: ['recurring'] as const,
  savings: ['savings'] as const,
  bills: ['bills'] as const,
  analytics: ['analytics'] as const,
  financialSummary: (start: string, end: string) => ['analytics', 'summary', start, end] as const,
  totalBalance: ['analytics', 'total-balance'] as const,
  trends: (months: number) => ['analytics', 'trends', months] as const,
  categoryBreakdown: (start: string, end: string, type: string) =>
    ['analytics', 'breakdown', start, end, type] as const,
  topCategories: (start: string, end: string, limit: number) =>
    ['analytics', 'top', start, end, limit] as const,
  budgetUtilization: (asOf: string) => ['analytics', 'budget-utilization', asOf] as const,
}
