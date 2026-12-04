import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom'
import { PageLoading } from '@/components/common/loading-state'
import { AppLayout } from '@/components/layout/app-layout'
import { AppLockGate } from '@/features/lock/app-lock-gate'
import { ProtectedRoute, PublicOnlyRoute } from '@/features/auth/protected-route'
import { AboutPage } from '@/features/about/about-page'
import { ContactPage } from '@/features/contact/contact-page'
import { FaqPage } from '@/features/faq/faq-page'
import { FeaturesPage } from '@/features/features/features-page'
import { HowItWorksPage } from '@/features/how-it-works/how-it-works-page'
import { LandingPage } from '@/features/landing/landing-page'
import { SecurityPage } from '@/features/security/security-page'
import { ScrollToTop } from '@/components/layout/scroll-to-top'
import { RouteErrorPage } from '@/features/misc/route-error-page'
import { NoIndex } from '@/components/common/no-index'
import { loadRouteChunk } from '@/lib/route-chunk'

/**
 * Every page is a separate chunk. `loadRouteChunk` sits in front of each import
 * so a chunk that is missing offline or has been dropped by a new deployment
 * turns into a recovery screen instead of a rejected dynamic import.
 */
const SignInPage = lazy(() =>
  loadRouteChunk('sign-in', () => import('@/features/auth/pages/sign-in-page')).then((module) => ({
    default: module.SignInPage,
  })),
)
const SignUpPage = lazy(() =>
  loadRouteChunk('sign-up', () => import('@/features/auth/pages/sign-up-page')).then((module) => ({
    default: module.SignUpPage,
  })),
)
const ForgotPasswordPage = lazy(() =>
  loadRouteChunk('forgot-password', () =>
    import('@/features/auth/pages/forgot-password-page'),
  ).then((module) => ({ default: module.ForgotPasswordPage })),
)
const ResetPasswordPage = lazy(() =>
  loadRouteChunk('reset-password', () =>
    import('@/features/auth/pages/reset-password-page'),
  ).then((module) => ({ default: module.ResetPasswordPage })),
)
const AuthCallbackPage = lazy(() =>
  loadRouteChunk('auth-callback', () =>
    import('@/features/auth/pages/auth-callback-page'),
  ).then((module) => ({ default: module.AuthCallbackPage })),
)
const DashboardPage = lazy(() =>
  loadRouteChunk('dashboard', () => import('@/features/dashboard/dashboard-page')).then(
    (module) => ({ default: module.DashboardPage }),
  ),
)
const TransactionsPage = lazy(() =>
  loadRouteChunk('transactions', () =>
    import('@/features/transactions/transactions-page'),
  ).then((module) => ({ default: module.TransactionsPage })),
)
const AccountsPage = lazy(() =>
  loadRouteChunk('accounts', () => import('@/features/accounts/accounts-page')).then(
    (module) => ({ default: module.AccountsPage }),
  ),
)
const BudgetsPage = lazy(() =>
  loadRouteChunk('budgets', () => import('@/features/budgets/budgets-page')).then(
    (module) => ({ default: module.BudgetsPage }),
  ),
)
const CategoriesPage = lazy(() =>
  loadRouteChunk('categories', () => import('@/features/categories/categories-page')).then(
    (module) => ({ default: module.CategoriesPage }),
  ),
)
const AnalyticsPage = lazy(() =>
  loadRouteChunk('analytics', () => import('@/features/analytics/analytics-page')).then(
    (module) => ({ default: module.AnalyticsPage }),
  ),
)
const ReportsPage = lazy(() =>
  loadRouteChunk('reports', () => import('@/features/reports/reports-page')).then(
    (module) => ({ default: module.ReportsPage }),
  ),
)
const SettingsPage = lazy(() =>
  loadRouteChunk('settings', () => import('@/features/settings/settings-page')).then(
    (module) => ({ default: module.SettingsPage }),
  ),
)
const RecurringPage = lazy(() =>
  loadRouteChunk('recurring', () => import('@/features/recurring/recurring-page')).then(
    (module) => ({ default: module.RecurringPage }),
  ),
)
const SavingsPage = lazy(() =>
  loadRouteChunk('savings', () => import('@/features/savings/savings-page')).then(
    (module) => ({ default: module.SavingsPage }),
  ),
)
const BillsPage = lazy(() =>
  loadRouteChunk('bills', () => import('@/features/bills/bills-page')).then((module) => ({
    default: module.BillsPage,
  })),
)
const NotificationsPage = lazy(() =>
  loadRouteChunk('notifications', () =>
    import('@/features/notifications/notifications-page'),
  ).then((module) => ({ default: module.NotificationsPage })),
)
const NotFoundPage = lazy(() =>
  loadRouteChunk('not-found', () => import('@/features/misc/not-found-page')).then(
    (module) => ({ default: module.NotFoundPage }),
  ),
)

/**
 * Shared shell for every route. `ScrollToTop` sits above the outlet so a new
 * page always starts at the top (or at the `#section` it was opened with).
 */
function RootLayout() {
  return (
    <>
      <ScrollToTop />
      <Outlet />
    </>
  )
}

function suspense(element: React.ReactNode): React.ReactElement {
  return <Suspense fallback={<PageLoading />}>{element}</Suspense>
}

/**
 * One pathless root route carries the `errorElement`, so a failed chunk, a
 * loader error or a crash while rendering any page — public or protected —
 * lands on the friendly recovery screen instead of React's developer error
 * screen. React Router always installs a boundary on the root match.
 */
export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    element: <RootLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/features', element: <FeaturesPage /> },
      { path: '/how-it-works', element: <HowItWorksPage /> },
      { path: '/security', element: <SecurityPage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/faq', element: <FaqPage /> },
      { path: '/contact', element: <ContactPage /> },
      {
        element: <PublicOnlyRoute />,
        children: [
          { path: '/sign-in', element: suspense(<NoIndex><SignInPage /></NoIndex>) },
          { path: '/sign-up', element: suspense(<NoIndex><SignUpPage /></NoIndex>) },
          { path: '/forgot-password', element: suspense(<NoIndex><ForgotPasswordPage /></NoIndex>) },
        ],
      },
      // Email links land here; reachable signed in or signed out.
      { path: '/auth/callback', element: suspense(<NoIndex><AuthCallbackPage /></NoIndex>) },
      // Reachable while signed in: the recovery link creates a session first.
      { path: '/reset-password', element: suspense(<NoIndex><ResetPasswordPage /></NoIndex>) },
      {
        element: <ProtectedRoute />,
        children: [
          {
            element: (
              <AppLockGate>
                <AppLayout />
              </AppLockGate>
            ),
            children: [
              { path: '/dashboard', element: suspense(<NoIndex><DashboardPage /></NoIndex>) },
              { path: '/transactions', element: suspense(<NoIndex><TransactionsPage /></NoIndex>) },
              { path: '/accounts', element: suspense(<NoIndex><AccountsPage /></NoIndex>) },
              { path: '/budgets', element: suspense(<NoIndex><BudgetsPage /></NoIndex>) },
              { path: '/recurring', element: suspense(<NoIndex><RecurringPage /></NoIndex>) },
              { path: '/savings', element: suspense(<NoIndex><SavingsPage /></NoIndex>) },
              { path: '/bills', element: suspense(<NoIndex><BillsPage /></NoIndex>) },
              { path: '/categories', element: suspense(<NoIndex><CategoriesPage /></NoIndex>) },
              { path: '/analytics', element: suspense(<NoIndex><AnalyticsPage /></NoIndex>) },
              { path: '/reports', element: suspense(<NoIndex><ReportsPage /></NoIndex>) },
              { path: '/notifications', element: suspense(<NoIndex><NotificationsPage /></NoIndex>) },
              { path: '/settings', element: suspense(<NoIndex><SettingsPage /></NoIndex>) },
            ],
          },
        ],
      },
      { path: '/app', element: <Navigate to="/dashboard" replace /> },
      { path: '*', element: suspense(<NotFoundPage />) },
    ],
  },
])
