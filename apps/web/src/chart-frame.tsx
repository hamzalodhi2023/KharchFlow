/**
 * Temporary visual harness (not part of the shipped app): renders the real
 * "Spending by category" card at a controlled viewport width so the mobile
 * layout can be inspected in a browser. Deleted after verification.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { CategoryBreakdownRow } from '@spendwise/shared'
import { AuthProvider } from '@/features/auth/auth-context'
import { ThemeProvider } from '@/app/providers/theme-provider'
import { ChartContainer } from '@/components/charts/chart-container'
import { CategoryDonut } from '@/features/dashboard/components/category-donut'
import './index.css'

const DATA: CategoryBreakdownRow[] = [
  {
    category_id: 'a1',
    category_name: 'Groceries',
    category_color: '#059669',
    category_icon: 'shopping-cart',
    total: 24500,
    transaction_count: 12,
    share_percentage: 34.4,
  },
  {
    category_id: 'a2',
    category_name: 'Transport',
    category_color: '#0ea5e9',
    category_icon: 'car',
    total: 15200,
    transaction_count: 9,
    share_percentage: 21.3,
  },
  {
    category_id: 'a3',
    category_name: 'Eating out',
    category_color: '#f59e0b',
    category_icon: 'utensils',
    total: 11800,
    transaction_count: 7,
    share_percentage: 16.6,
  },
  {
    category_id: 'a4',
    category_name: 'Utilities',
    category_color: '#8b5cf6',
    category_icon: 'zap',
    total: 9400,
    transaction_count: 3,
    share_percentage: 13.2,
  },
  {
    category_id: 'a5',
    category_name: 'Health',
    category_color: '#ec4899',
    category_icon: 'heart-pulse',
    total: 6300,
    transaction_count: 2,
    share_percentage: 8.8,
  },
  {
    category_id: 'a6',
    category_name: 'Other',
    category_color: '#14b8a6',
    category_icon: 'more-horizontal',
    total: 3900,
    transaction_count: 4,
    share_percentage: 5.7,
  },
]

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

function Frame() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <div className="min-h-full bg-canvas p-3">
            <div className="grid gap-4" data-testid="chart-card">
              <ChartContainer
                title="Spending by category"
                description="November 2026"
                height={230}
                growOnMobile
              >
                <CategoryDonut data={DATA} />
              </ChartContainer>
            </div>
          </div>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Frame />
  </StrictMode>,
)
