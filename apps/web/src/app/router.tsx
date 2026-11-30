import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate, useRouteError } from 'react-router-dom'
import { PageLoading } from '@/components/common/loading-state'
import { AppLayout } from '@/components/layout/app-layout'
import { AppLockGate } from '@/features/lock/app-lock-gate'
import { ProtectedRoute, PublicOnlyRoute } from '@/features/auth/protected-route'
import { LandingPage } from '@/features/landing/landing-page'
import { Button } from '@/components/ui/button'

const SignInPage = lazy(() =>
  import('@/features/auth/pages/sign-in-page').then((module) => ({ default: module.SignInPage })),
)
const SignUpPage = lazy(() =>
  import('@/features/auth/pages/sign-up-page').then((module) => ({ default: module.SignUpPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth/pages/forgot-password-page').then((module) => ({
    default: module.ForgotPasswordPage,
  })),
)
const ResetPasswordPage = lazy(() =>
  import('@/features/auth/pages/reset-password-page').then((module) => ({
    default: module.ResetPasswordPage,
  })),
)
const AuthCallbackPage = lazy(() =>
  import('@/features/auth/pages/auth-callback-page').then((module) => ({
    default: module.AuthCallbackPage,
  })),
)
const DashboardPage = lazy(() =>
  import('@/features/dashboard/dashboard-page').then((module) => ({ default: module.DashboardPage })),
)
const TransactionsPage = lazy(() =>
  import('@/features/transactions/transactions-page').then((module) => ({
    default: module.TransactionsPage,
  })),
)
const AccountsPage = lazy(() =>
  import('@/features/accounts/accounts-page').then((module) => ({ default: module.AccountsPage })),
)
const BudgetsPage = lazy(() =>
  import('@/features/budgets/budgets-page').then((module) => ({ default: module.BudgetsPage })),
)
const CategoriesPage = lazy(() =>
  import('@/features/categories/categories-page').then((module) => ({
    default: module.CategoriesPage,
  })),
)
const AnalyticsPage = lazy(() =>
  import('@/features/analytics/analytics-page').then((module) => ({ default: module.AnalyticsPage })),
)
const ReportsPage = lazy(() =>
  import('@/features/reports/reports-page').then((module) => ({ default: module.ReportsPage })),
)
const SettingsPage = lazy(() =>
  import('@/features/settings/settings-page').then((module) => ({ default: module.SettingsPage })),
)
const NotificationsPage = lazy(() =>
  import('@/features/notifications/notifications-page').then((module) => ({
    default: module.NotificationsPage,
  })),
)
const NotFoundPage = lazy(() =>
  import('@/features/misc/not-found-page').then((module) => ({ default: module.NotFoundPage })),
)

function suspense(element: React.ReactNode): React.ReactElement {
  return <Suspense fallback={<PageLoading />}>{element}</Suspense>
}

function RouteErrorPage() {
  const error = useRouteError()
  const message = error instanceof Error ? error.message : 'An unexpected error occurred.'

  return (
    <div className="flex min-h-dvh items-center justify-center px-5">
      <div className="max-w-md rounded-card border border-line bg-surface p-6 text-center">
        <h1 className="text-lg font-semibold text-ink">This page did not load</h1>
        <p className="mt-2 text-sm text-ink-muted">{message}</p>
        <Button className="mt-4" onClick={() => window.location.assign('/dashboard')}>
          Go to dashboard
        </Button>
      </div>
    </div>
  )
}

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage />, errorElement: <RouteErrorPage /> },
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: '/sign-in', element: suspense(<SignInPage />) },
      { path: '/sign-up', element: suspense(<SignUpPage />) },
      { path: '/forgot-password', element: suspense(<ForgotPasswordPage />) },
    ],
  },
  // Email links land here; reachable signed in or signed out.
  { path: '/auth/callback', element: suspense(<AuthCallbackPage />) },
  // Reachable while signed in: the recovery link creates a session first.
  { path: '/reset-password', element: suspense(<ResetPasswordPage />) },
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
          { path: '/dashboard', element: suspense(<DashboardPage />) },
          { path: '/transactions', element: suspense(<TransactionsPage />) },
          { path: '/accounts', element: suspense(<AccountsPage />) },
          { path: '/budgets', element: suspense(<BudgetsPage />) },
          { path: '/categories', element: suspense(<CategoriesPage />) },
          { path: '/analytics', element: suspense(<AnalyticsPage />) },
          { path: '/reports', element: suspense(<ReportsPage />) },
          { path: '/notifications', element: suspense(<NotificationsPage />) },
          { path: '/settings', element: suspense(<SettingsPage />) },
        ],
      },
    ],
  },
  { path: '/app', element: <Navigate to="/dashboard" replace /> },
  { path: '*', element: suspense(<NotFoundPage />) },
])
