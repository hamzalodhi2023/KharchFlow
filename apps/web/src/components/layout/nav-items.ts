import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bot,
  FileText,
  LayoutDashboard,
  PiggyBank,
  ReceiptText,
  Repeat,
  Settings,
  Tags,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { MessageKey } from '@/i18n'

export interface NavItem {
  to: string
  labelKey: MessageKey
  icon: LucideIcon
}

export interface NavGroup {
  labelKey: MessageKey
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'nav.overview',
    items: [
      { to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
      { to: '/analytics', labelKey: 'nav.analytics', icon: BarChart3 },
    ],
  },
  {
    labelKey: 'nav.money',
    items: [
      { to: '/transactions', labelKey: 'nav.transactions', icon: ArrowLeftRight },
      { to: '/accounts', labelKey: 'nav.accounts', icon: Wallet },
      { to: '/budgets', labelKey: 'nav.budgets', icon: PiggyBank },
      { to: '/recurring', labelKey: 'nav.recurring', icon: Repeat },
      { to: '/savings', labelKey: 'nav.savings', icon: Target },
      { to: '/bills', labelKey: 'nav.bills', icon: ReceiptText },
    ],
  },
  {
    labelKey: 'nav.manage',
    items: [
      { to: '/categories', labelKey: 'nav.categories', icon: Tags },
      { to: '/reports', labelKey: 'nav.reports', icon: FileText },
      { to: '/notifications', labelKey: 'nav.notifications', icon: Bell },
      { to: '/settings', labelKey: 'nav.settings', icon: Settings },
      { to: '/ai', labelKey: 'nav.aiAssistant', icon: Bot },
    ],
  },
]

/** Bottom bar on phones: the five destinations used most often. */
export const MOBILE_NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', labelKey: 'nav.home', icon: LayoutDashboard },
  { to: '/transactions', labelKey: 'nav.activity', icon: ArrowLeftRight },
  { to: '/budgets', labelKey: 'nav.budgets', icon: PiggyBank },
  { to: '/analytics', labelKey: 'nav.insights', icon: BarChart3 },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings },
]
