import { LogOut } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Brand } from '@/components/common/brand'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/auth-context'
import { signOutSafely } from '@/features/auth/sign-out'
import { useProfileQuery } from '@/features/auth/hooks'
import { useUnreadNotificationCount } from '@/features/notifications/store'
import { useI18n } from '@/i18n'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/cn'
import { NAV_GROUPS } from './nav-items'

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const unreadNotifications = useUnreadNotificationCount()
  const { t } = useI18n()

  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4 scrollbar-slim" aria-label={t('nav.main')}>
      {NAV_GROUPS.map((group) => (
        <div key={group.labelKey}>
          <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
            {t(group.labelKey)}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-brand-soft text-brand'
                        : 'text-ink-muted hover:bg-canvas hover:text-ink',
                    )
                  }
                >
                  <item.icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t(item.labelKey)}</span>
                  {item.to === '/notifications' && unreadNotifications > 0 ? (
                    <span className="ms-auto shrink-0 rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink">
                      {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

export function SidebarProfile({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth()
  const { data: profile, isLoading } = useProfileQuery()
  const navigate = useNavigate()
  const client = useQueryClient()
  const { t } = useI18n()

  const handleSignOut = async () => {
    try {
      const { pending } = await signOutSafely()
      client.clear()
      onNavigate?.()
      navigate('/sign-in', { replace: true })
      if (pending > 0) {
        toast.warning(
          `${pending} ${pending === 1 ? 'change is' : 'changes are'} saved on this device and will sync after you sign in again.`,
        )
      } else {
        toast.success(t('topbar.signedOut'))
      }
    } catch (error) {
      toast.error(describeError(error, 'Could not sign out.'))
    }
  }

  const name = profile?.full_name || user?.email || 'Account'
  const email = profile?.email || user?.email || ''

  return (
    <div className="border-t border-line p-3">
      {isLoading ? (
        <div className="space-y-2 px-1 py-1">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-40" />
        </div>
      ) : (
        <div className="min-w-0 px-1 py-1">
          <p className="truncate text-sm font-medium text-ink">{name}</p>
          <p className="truncate text-xs text-ink-muted">{email}</p>
        </div>
      )}
      <button
        type="button"
        onClick={handleSignOut}
        className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
      >
        <LogOut className="size-4" aria-hidden="true" />
        {t('topbar.signOut')}
      </button>
    </div>
  )
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <aside className="fixed inset-y-0 start-0 z-30 hidden w-[260px] flex-col border-e border-line bg-surface lg:flex">
      <div className="flex h-16 items-center border-b border-line px-5">
        <Brand to="/dashboard" />
      </div>
      <NavLinks onNavigate={onNavigate} />
      <SidebarProfile onNavigate={onNavigate} />
    </aside>
  )
}
