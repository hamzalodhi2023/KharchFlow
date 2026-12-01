import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, LogOut, Menu, Plus, Settings, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Brand } from '@/components/common/brand'
import { buttonStyles } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { signOutSafely } from '@/features/auth/sign-out'
import { useProfileQuery } from '@/features/auth/hooks'
import { useUnreadNotificationCount } from '@/features/notifications/store'
import { useI18n } from '@/i18n'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/cn'
import { ThemeToggle } from './theme-toggle'

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
  return `${first}${last}`.toUpperCase() || 'U'
}

function UserMenu() {
  const { user } = useAuth()
  const { data: profile } = useProfileQuery()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const client = useQueryClient()
  const { t } = useI18n()

  useEffect(() => {
    if (!open) return
    const handlePointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const name = profile?.full_name || user?.email || 'Account'

  const handleSignOut = async () => {
    try {
      setOpen(false)
      const { pending } = await signOutSafely()
      client.clear()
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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-lg py-1 ps-1 pe-2 transition-colors hover:bg-canvas"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('topbar.accountMenu')}
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">
          {initials(name)}
        </span>
        <span className="hidden max-w-32 truncate text-sm font-medium text-ink sm:block">{name}</span>
        <ChevronDown className="size-4 text-ink-subtle" aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute end-0 top-full z-40 mt-2 w-56 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-line bg-elevated shadow-pop animate-in-up"
        >
          <div className="border-b border-line px-3 py-2.5">
            <p className="truncate text-sm font-medium text-ink">{name}</p>
            <p className="truncate text-xs text-ink-muted">{profile?.email ?? user?.email}</p>
          </div>
          <Link
            to="/settings"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3 py-2 text-sm text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            <UserRound className="size-4" aria-hidden="true" />
            {t('topbar.profile')}
          </Link>
          <Link
            to="/settings?tab=preferences"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3 py-2 text-sm text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            <Settings className="size-4" aria-hidden="true" />
            {t('topbar.preferences')}
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 border-t border-line px-3 py-2 text-sm text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            <LogOut className="size-4" aria-hidden="true" />
            {t('topbar.signOut')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const unreadNotifications = useUnreadNotificationCount()
  const { t } = useI18n()

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur supports-[backdrop-filter]:bg-canvas/70">
      <div className="flex h-16 items-center gap-1.5 px-3 sm:gap-2 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted transition-colors hover:text-ink lg:hidden"
          aria-label={t('nav.open')}
        >
          <Menu className="size-4" aria-hidden="true" />
        </button>

        <div className="min-w-0 lg:hidden">
          <Brand
            to="/dashboard"
            className="text-sm"
            wordmarkClassName="hidden text-base min-[400px]:inline"
          />
        </div>

        <div className="flex-1" />

        <Link
          to="/transactions?new=1"
          className={cn(buttonStyles({ size: 'sm' }), 'gap-1.5')}
        >
          <Plus className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t('topbar.newTransaction')}</span>
          <span className="sr-only sm:hidden">{t('topbar.newTransaction')}</span>
        </Link>

        <Link
          to="/notifications"
          className="relative inline-flex size-9 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
          aria-label={
            unreadNotifications > 0
              ? `${t('topbar.notifications')}, ${unreadNotifications} ${t('topbar.unread')}`
              : t('topbar.notifications')
          }
        >
          <Bell className="size-4" aria-hidden="true" />
          {unreadNotifications > 0 ? (
            <span
              className="absolute end-1.5 top-1.5 size-2 rounded-full bg-brand ring-2 ring-canvas"
              aria-hidden="true"
            />
          ) : null}
        </Link>

        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  )
}
