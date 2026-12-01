import { useCallback, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { MobileDrawer } from './mobile-drawer'
import { MobileNavigation } from './mobile-navigation'
import { NavLinks, Sidebar, SidebarProfile } from './sidebar'
import { SyncStatusBar } from './sync-status-bar'
import { Topbar } from './topbar'
import { PlanningRunner } from '@/features/planning/runner'
import { RefreshDataBar } from '@/features/refresh/refresh-data-bar'
import { useI18n } from '@/i18n'

export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  const { t } = useI18n()

  return (
    <div className="min-h-dvh bg-canvas">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-pop"
      >
        {t('nav.skip')}
      </a>

      <Sidebar />

      <MobileDrawer open={drawerOpen} onClose={closeDrawer}>
        <NavLinks onNavigate={closeDrawer} />
        <SidebarProfile onNavigate={closeDrawer} />
      </MobileDrawer>

      <div className="flex min-h-dvh flex-col lg:ps-[260px]">
        <Topbar onOpenSidebar={() => setDrawerOpen(true)} />
        <main
          id="main-content"
          className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-7"
        >
          <SyncStatusBar />
          <PlanningRunner />
          <Outlet />
          <RefreshDataBar />
        </main>
      </div>

      <MobileNavigation />
    </div>
  )
}
