import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { NavLink, useLocation } from 'react-router-dom'
import { Brand } from '@/components/common/brand'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { buttonStyles } from '@/components/ui/button'
import { cn } from '@/lib/cn'

export interface PublicNavItem {
  to: string
  label: string
  end?: boolean
}

/**
 * The single source of truth for public navigation. Every public page renders
 * this list in the same order, and every entry is a dedicated route — never an
 * in-page anchor.
 */
export const PUBLIC_NAV_ITEMS: PublicNavItem[] = [
  { to: '/', label: 'Home', end: true },
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/security', label: 'Security' },
  { to: '/about', label: 'About' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
]

export function Navbar() {
  const [open, setOpen] = useState(false)
  const location = useLocation()

  // A link tap, Back or Forward all change the location: the menu must not stay open.
  useEffect(() => {
    setOpen(false)
  }, [location.pathname, location.search, location.hash])

  // Stop the page behind the mobile panel from scrolling, and close on Escape.
  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const desktopLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'relative py-1 text-sm transition-colors',
      isActive ? 'font-medium text-ink' : 'text-ink-muted hover:text-ink',
      isActive &&
        'after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-brand',
    )

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center justify-between py-3 text-sm transition-colors',
      isActive ? 'font-medium text-brand' : 'text-ink-muted hover:text-ink',
    )

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5">
        <Brand />

        <nav aria-label="Public" className="hidden items-center gap-5 lg:flex">
          {PUBLIC_NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={desktopLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle className="hidden sm:inline-flex" />
          <NavLink
            to="/sign-in"
            className={cn(buttonStyles({ variant: 'ghost', size: 'sm' }), 'hidden sm:inline-flex')}
          >
            Sign in
          </NavLink>
          <NavLink to="/sign-up" className={buttonStyles({ size: 'sm' })}>
            Get started
          </NavLink>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted transition-colors hover:text-ink lg:hidden"
            aria-expanded={open}
            aria-controls="public-mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {open ? (
        <div
          id="public-mobile-nav"
          className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-canvas lg:hidden"
        >
          <nav aria-label="Public mobile" className="mx-auto w-full max-w-6xl px-5 py-2">
            <ul className="divide-y divide-line/70">
              {PUBLIC_NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} className={mobileLinkClass}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-2 py-4">
              <NavLink
                to="/sign-in"
                className={cn(buttonStyles({ variant: 'outline' }), 'w-full justify-center')}
              >
                Sign in
              </NavLink>
              <NavLink to="/sign-up" className={cn(buttonStyles({}), 'w-full justify-center')}>
                Get started
              </NavLink>
            </div>

            <div className="flex items-center justify-between border-t border-line/70 py-3 text-sm text-ink-muted">
              <span>Appearance</span>
              <ThemeToggle />
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  )
}
