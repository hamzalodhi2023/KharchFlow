import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Bell, Check, Plus, ReceiptText, RotateCcw, Trash2, WifiOff } from 'lucide-react'
import type { Bill } from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageLoading } from '@/components/common/loading-state'
import { PageHeader } from '@/components/layout/page-header'
import { useAuth } from '@/features/auth/auth-context'
import { useCurrency } from '@/hooks/use-currency'
import { useI18n } from '@/i18n'
import { describeError } from '@/lib/errors'
import { useOnline } from '@/lib/use-online'
import { notificationCapability, requestNotificationPermission, type NotificationCapability } from '@/features/planning/browser-notifications'
import { withBillStatus } from './bill-status'
import { BillForm } from './components/bill-form'
import {
  useBillsData,
  useDeleteBill,
  useMarkBillPaid,
  useMarkBillUnpaid,
} from './hooks'
import {
  DEFAULT_REMINDER_PREFERENCES,
  readReminderPreferences,
  writeReminderPreferences,
  type BillReminderPreferences,
} from './reminder-state'

export function BillsPage() {
  const { t, formatDate } = useI18n()
  const online = useOnline()
  const { user } = useAuth()
  const { format } = useCurrency()
  const { data, isLoading, isError, error, refetch } = useBillsData()
  const markPaid = useMarkBillPaid()
  const markUnpaid = useMarkBillUnpaid()
  const deleteBill = useDeleteBill()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Bill | null>(null)
  const [deleting, setDeleting] = useState<Bill | null>(null)
  const [preferences, setPreferences] = useState<BillReminderPreferences>(
    DEFAULT_REMINDER_PREFERENCES,
  )
  const [capability, setCapability] = useState<NotificationCapability>('unsupported')

  useEffect(() => {
    if (!user) return
    setPreferences(readReminderPreferences(user.id))
  }, [user])

  useEffect(() => {
    setCapability(notificationCapability())
  }, [])

  const rows = useMemo(
    () =>
      (data?.bills ?? [])
        .map((bill) => withBillStatus(bill, data?.payments ?? []))
        .sort((left, right) => left.due_date.localeCompare(right.due_date)),
    [data],
  )

  const overdue = rows.filter((bill) => bill.status_label === 'overdue')
  const upcoming = rows.filter((bill) => bill.status_label !== 'overdue')
  const unpaidCount = rows.filter((bill) => bill.status_label !== 'paid').length

  const savePreferences = (next: BillReminderPreferences) => {
    setPreferences(next)
    if (user) writeReminderPreferences(user.id, next)
  }

  const enableNotifications = async () => {
    const result = await requestNotificationPermission()
    setCapability(result)
    if (result === 'granted') savePreferences({ ...preferences, browserNotifications: true })
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteBill.mutateAsync(deleting.id)
      setDeleting(null)
    } catch (deleteError) {
      toast.error(describeError(deleteError, 'Could not remove this bill.'))
    }
  }

  const renderBill = (bill: (typeof rows)[number]) => {
    const tone =
      bill.status_label === 'overdue'
        ? 'critical'
        : bill.status_label === 'paid'
          ? 'positive'
          : 'caution'
    const label =
      bill.status_label === 'overdue'
        ? t('planning.overdue')
        : bill.status_label === 'paid'
          ? t('planning.paid')
          : bill.days_until_due === 0
            ? t('planning.dueToday')
            : t('planning.unpaid')

    return (
      <Card key={bill.id}>
        <CardHeader
          title={bill.name}
          description={
            bill.amount == null
              ? undefined
              : `${format(bill.amount)} · ${bill.currency}`
          }
          action={<Badge tone={tone}>{label}</Badge>}
        />
        <CardContent className="space-y-3">
          <p className="text-sm text-ink-muted">
            {formatDate(bill.due_date)}
            {bill.last_paid_on ? ` · ${t('planning.paid')} ${formatDate(bill.last_paid_on)}` : ''}
          </p>

          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            {bill.status_label === 'paid' && bill.frequency === 'once' ? (
              <Button
                size="sm"
                variant="outline"
                leftIcon={<RotateCcw className="size-4" />}
                isLoading={markUnpaid.isPending}
                onClick={() => void markUnpaid.mutateAsync(bill)}
              >
                {t('planning.unpaid')}
              </Button>
            ) : (
              <Button
                size="sm"
                leftIcon={<Check className="size-4" />}
                isLoading={markPaid.isPending}
                onClick={() => void markPaid.mutateAsync(bill)}
              >
                {t('bills.markPaid')}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(bill)
                setFormOpen(true)
              }}
            >
              {t('common.edit')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-critical"
              leftIcon={<Trash2 className="size-4" />}
              onClick={() => setDeleting(bill)}
            >
              {t('common.delete')}
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.bills')}
        description={t('bills.description')}
        actions={
          <Button
            leftIcon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            {t('bills.new')}
          </Button>
        }
      />

      {!online ? (
        <div className="flex items-center gap-2 rounded-lg border border-caution/25 bg-caution-soft px-3 py-2 text-sm text-caution">
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          <p>{t('planning.offline')}</p>
        </div>
      ) : null}

      <Card>
        <CardHeader title={t('bills.reminderPrefs')} description={t('bills.reminderPrefsDesc')} />
        <CardContent className="space-y-3">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={preferences.enabled}
              onChange={(event) => savePreferences({ ...preferences, enabled: event.target.checked })}
            />
            <span>{t('bills.reminderPrefs')}</span>
          </label>

          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={preferences.browserNotifications && capability === 'granted'}
              disabled={capability !== 'granted'}
              onChange={(event) =>
                savePreferences({ ...preferences, browserNotifications: event.target.checked })
              }
            />
            <span>{t('bills.notifications')}</span>
          </label>

          {capability === 'default' ? (
            <Button size="sm" variant="outline" leftIcon={<Bell className="size-4" />} onClick={() => void enableNotifications()}>
              {t('bills.notifications')}
            </Button>
          ) : null}

          {capability === 'denied' ? (
            <p className="text-xs text-critical">{t('bills.notifications')}: {t('planning.paused')}</p>
          ) : null}

          <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-ink-muted">
            {t('bills.limitation')}
          </p>
        </CardContent>
      </Card>

      {isLoading ? (
        <PageLoading cards={2} rows={3} />
      ) : isError ? (
        <ErrorState error={error} title="Could not load bills" onRetry={() => void refetch()} />
      ) : rows.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState
            title={t('bills.empty')}
            description={t('bills.emptyDesc')}
            icon={ReceiptText}
            action={
              <Button leftIcon={<Plus className="size-4" />} onClick={() => setFormOpen(true)}>
                {t('bills.new')}
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <p className="text-sm text-ink-muted">
            {unpaidCount} · {t('planning.unpaid')}
          </p>

          {overdue.length > 0 ? (
            <section aria-labelledby="overdue-bills">
              <h2 id="overdue-bills" className="mb-3 text-sm font-semibold text-critical">
                {t('planning.overdue')}
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">{overdue.map(renderBill)}</div>
            </section>
          ) : null}

          <section aria-labelledby="upcoming-bills">
            <h2 id="upcoming-bills" className="mb-3 text-sm font-semibold text-ink">
              {t('planning.upcoming')}
            </h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-ink-muted">{t('alerts.none')}</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">{upcoming.map(renderBill)}</div>
            )}
          </section>
        </>
      )}

      <BillForm open={formOpen} onClose={() => setFormOpen(false)} bill={editing} />

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('common.delete')}
        description={deleting?.name}
        isPending={deleteBill.isPending}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
