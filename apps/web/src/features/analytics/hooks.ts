import { useQuery } from '@tanstack/react-query'
import type { CategoryType } from '@spendwise/shared'
import { queryKeys } from '@/lib/query-client'
import {
  fetchBudgetUtilization,
  fetchCategoryBreakdown,
  fetchFinancialSummary,
  fetchMonthlyTrends,
  fetchTopSpendingCategories,
  fetchTotalBalance,
} from '@/services/analytics'

export function useTotalBalance() {
  return useQuery({ queryKey: queryKeys.totalBalance, queryFn: fetchTotalBalance })
}

export function useFinancialSummary(start: string, end: string) {
  return useQuery({
    queryKey: queryKeys.financialSummary(start, end),
    queryFn: () => fetchFinancialSummary(start, end),
  })
}

export function useMonthlyTrends(months: number) {
  return useQuery({
    queryKey: queryKeys.trends(months),
    queryFn: () => fetchMonthlyTrends(months),
  })
}

export function useCategoryBreakdown(start: string, end: string, type: CategoryType = 'expense') {
  return useQuery({
    queryKey: queryKeys.categoryBreakdown(start, end, type),
    queryFn: () => fetchCategoryBreakdown(start, end, type),
  })
}

export function useTopCategories(start: string, end: string, limit = 5) {
  return useQuery({
    queryKey: queryKeys.topCategories(start, end, limit),
    queryFn: () => fetchTopSpendingCategories(start, end, limit),
  })
}

export function useBudgetUtilization(asOf: string) {
  return useQuery({
    queryKey: queryKeys.budgetUtilization(asOf),
    queryFn: () => fetchBudgetUtilization(asOf),
  })
}
