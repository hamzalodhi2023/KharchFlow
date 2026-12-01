import { useState } from 'react'
import { Bell, BellRing, Check, CheckCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/common/empty-state'
import { PageHeader } from '@/components/layout/page-header'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/cn'
import { formatNotificationTime } from './format'
import {
  markAllNotificationsRead,
  markNotificationRead,
  useNotifications,
  type AppNotification,
} from './store'

const TONE_STYLES: Record<AppNotification['tone'], string> = {
  info: 'bg-brand-soft text-brand',
  success: 'bg-positive-soft text-positive',
  warning: 'bg-caution-soft text-caution',
  error: 'bg-critical-soft text-critical',
}

type Filter = 'all' | 'unread'

export function NotificationsPage() {
  const { t } = useI18n()
  const notifications = useNotifications()
  const [filter, setFilter] = useState<Filter>('all')

  const unreadCount = notifications.filter((item) => !item.read).length
  const visible = filter === 'unread' ? notifications.filter((item) => !item.read) : notifications

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.notifications')}
        description="Refreshes, sync results and other activity from your account."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={markAllNotificationsRead}
            disabled={unreadCount === 0}
            leftIcon={<CheckCheck className="size-4" aria-hidden="true" />}
          >
            Mark all as read
          </Button>
        }
      />

      <div
        className="flex w-fit gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1"
        role="tablist"
        aria-label="Filter notifications"
      >
        {([
          { key: 'all', label: 'All' },
          { key: 'unread', label: `Unread${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
        ] as const).map((option) => (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={filter === option.key}
            onClick={() => setFilter(option.key)}
            className={cn(
              'shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              filter === option.key ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:text-ink',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <Card>
        {visible.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            description={
              filter === 'unread'
                ? 'You have read everything. New activity will appear here.'
                : 'Refresh your data or sync changes and the result will be listed here.'
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
                      TONE_STYLES[item.tone],
                    )}
                  >
                    {item.read ? (
                      <Bell className="size-4" aria-hidden="true" />
                    ) : (
                      <BellRing className="size-4" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className={cn(
                          'text-sm text-ink',
                          item.read ? 'font-medium' : 'font-semibold',
                        )}
                      >
                        {item.title}
                      </p>
                      {!item.read ? <Badge tone="brand">New</Badge> : null}
                    </div>
                    <p className="mt-0.5 break-words text-sm text-ink-muted">{item.message}</p>
                    <p className="mt-1 text-xs text-ink-subtle">
                      <time dateTime={item.createdAt}>{formatNotificationTime(item.createdAt)}</time>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 ps-11 sm:ps-0">
                  {item.read ? (
                    <span className="text-xs text-ink-subtle">Read</span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => markNotificationRead(item.id)}
                      leftIcon={<Check className="size-4" aria-hidden="true" />}
                    >
                      Mark as read
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
