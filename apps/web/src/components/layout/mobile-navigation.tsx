import { NavLink } from 'react-router-dom'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/cn'
import { MOBILE_NAV_ITEMS } from './nav-items'

export function MobileNavigation() {
  const { t } = useI18n()

  return (
    <nav
      data-mobile-nav=""
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label={t('nav.primary')}
    >
      <ul className="grid grid-cols-5">
        {MOBILE_NAV_ITEMS.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-medium transition-colors',
                  isActive ? 'text-brand' : 'text-ink-muted hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'rounded-full p-1 transition-colors',
                      isActive ? 'bg-brand-soft' : 'bg-transparent',
                    )}
                  >
                    <item.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="truncate">{t(item.labelKey)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
