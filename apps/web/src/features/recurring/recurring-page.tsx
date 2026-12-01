import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Pause, Play, Plus, Repeat, Trash2, WifiOff } from 'lucide-react'
import {
  RECURRENCE_FREQUENCY_LABELS,
  type RecurringTransaction,
} from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageLoading } from '@/components/common/loading-state'
import { PageHeader } from '@/components/layout/page-header'
import { useCategories } from '@/features/categories/hooks'
import { useAuth } from '@/features/auth/auth-context'
import { useCurrency } from '@/hooks/use-currency'
import { useI18n } from '@/i18n'
import { todayIso } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { useOnline } from '@/lib/use-online'
import { processDueRecurring } from './processor'
import { upcomingOccurrences } from './schedule'
import { ScheduleForm } from './components/schedule-form'
import {
  useDeleteRecurring,
  useRecurringTransactions,
  useSetRecurringStatus,
} from './hooks'

export function RecurringPage() {
  const { t, formatDate } = useI18n()
  const { user } = useAuth()
  const online = useOnline()
  const { format } = useCurrency()
  const { data: schedules, isLoading, isError, error, refetch } = useRecurringTransactions()
  const { data: categories } = useCategories()
  const setStatus = useSetRecurringStatus()
  const removeSchedule = useDeleteRecurring()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<RecurringTransaction | null>(null)
  const [deleting, setDeleting] = useState<RecurringTransaction | null>(null)

  const today = todayIso()
  const categoryNames = useMemo(
    () => new Map((categories ?? []).map((category) => [category.id, category.name])),
    [categories],
  )

  const ordered = useMemo(() => {
    const rows = schedules ?? []
    return [...rows].sort(
      (left, right) =>
        Number(left.status !== 'active') - Number(right.status !== 'active') ||
        left.next_occurrence_date.localeCompare(right.next_occurrence_date),
    )
  }, [schedules])

  const activeCount = ordered.filter((schedule) => schedule.status === 'active').length

  const refresh = async () => {
    if (!user) return
    await processDueRecurring(user.id)
    await refetch()
  }

  const handleStatus = async (schedule: RecurringTransaction, status: 'active' | 'paused') => {
    try {
      await setStatus.mutateAsync({ id: schedule.id, status })
      if (status === 'active') await refresh()
      else await refetch()
    } catch (statusError) {
      toast.error(describeError(statusError, 'Could not update this schedule.'))
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await removeSchedule.mutateAsync(deleting.id)
      setDeleting(null)
    } catch (deleteError) {
      toast.error(describeError(deleteError, 'Could not remove this schedule.'))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.recurring')}
        description={t('recurring.description')}
        actions={
          <Button
            leftIcon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            {t('recurring.new')}
          </Button>
        }
      />

      {!online ? (
        <div className="flex items-center gap-2 rounded-lg border border-caution/25 bg-caution-soft px-3 py-2 text-sm text-caution">
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          <p>{t('planning.offline')}</p>
        </div>
      ) : null}

      {isLoading ? (
        <PageLoading cards={2} rows={3} />
      ) : isError ? (
        <ErrorState error={error} title="Could not load schedules" onRetry={() => void refetch()} />
      ) : ordered.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState
            title={t('recurring.empty')}
            description={t('recurring.emptyDesc')}
            icon={Repeat}
            action={
              <Button leftIcon={<Plus className="size-4" />} onClick={() => setFormOpen(true)}>
                {t('recurring.new')}
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <p className="text-sm text-ink-muted">
            {activeCount} · {t('planning.upcoming')}
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            {ordered.map((schedule) => {
              const upcoming =
                schedule.status === 'active' ? upcomingOccurrences(schedule, today, 3) : []
              const tone =
                schedule.status === 'active'
                  ? 'positive'
                  : schedule.status === 'paused'
                    ? 'caution'
                    : 'neutral'
              const statusLabel =
                schedule.status === 'active'
                  ? t('planning.upcoming')
                  : schedule.status === 'paused'
                    ? t('planning.paused')
                    : t('planning.archived')

              return (
                <Card key={schedule.id}>
                  <CardHeader
                    title={schedule.title}
                    description={
                      schedule.description ??
                      `${RECURRENCE_FREQUENCY_LABELS[schedule.frequency]} · ${
                        categoryNames.get(schedule.category_id) ?? ''
                      }`
                    }
                    action={<Badge tone={tone}>{statusLabel}</Badge>}
                  />
                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-lg font-semibold tabular-nums text-ink">
                        {schedule.type === 'income' ? '+' : '−'}
                        {format(schedule.amount)}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {t('recurring.nextOn', { date: formatDate(schedule.next_occurrence_date) })}
                      </p>
                    </div>

                    {upcoming.length > 0 ? (
                      <ul className="flex flex-wrap gap-1.5" aria-label={t('planning.upcoming')}>
                        {upcoming.map((date) => (
                          <li
                            key={date}
                            className="rounded-full border border-line bg-canvas px-2 py-0.5 text-xs text-ink-muted"
                          >
                            {formatDate(date)}
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                      {schedule.status === 'active' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Pause className="size-4" />}
                          isLoading={setStatus.isPending}
                          onClick={() => void handleStatus(schedule, 'paused')}
                        >
                          {t('recurring.pause')}
                        </Button>
                      ) : null}
                      {schedule.status === 'paused' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Play className="size-4" />}
                          isLoading={setStatus.isPending}
                          onClick={() => void handleStatus(schedule, 'active')}
                        >
                          {t('recurring.resume')}
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditing(schedule)
                          setFormOpen(true)
                        }}
                      >
                        {t('common.edit')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-critical"
                        leftIcon={<Trash2 className="size-4" />}
                        onClick={() => setDeleting(schedule)}
                      >
                        {t('recurring.stop')}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </>
      )}

      <ScheduleForm open={formOpen} onClose={() => setFormOpen(false)} schedule={editing} />

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('recurring.stop')}
        description={
          <>
            <p>{deleting?.title}</p>
            <p className="mt-2 text-xs text-ink-subtle">{t('recurring.emptyDesc')}</p>
          </>
        }
        confirmLabel={t('common.delete')}
        isPending={removeSchedule.isPending}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
