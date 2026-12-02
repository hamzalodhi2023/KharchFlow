import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Archive, Check, Minus, Pause, Play, Plus, Target, Trash2, WifiOff } from 'lucide-react'
import type {
  ContributionKind,
  SavingsContribution,
  SavingsGoal,
  SavingsGoalProgress,
} from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageLoading } from '@/components/common/loading-state'
import { PageHeader } from '@/components/layout/page-header'
import { useCurrency } from '@/hooks/use-currency'
import { useI18n } from '@/i18n'
import { describeError } from '@/lib/errors'
import { percentLabel } from '@/lib/money'
import { useOnline } from '@/lib/use-online'
import { ContributionForm } from './components/contribution-form'
import { GoalForm } from './components/goal-form'
import {
  useDeleteContribution,
  useDeleteGoal,
  useGoalStatus,
  useSavingsData,
} from './hooks'
import { deriveGoalProgress, goalsSummary, sortContributions } from './goal-math'

export function SavingsPage() {
  const { t, formatDate } = useI18n()
  const online = useOnline()
  const { format } = useCurrency()
  const { data, isLoading, isError, error, refetch } = useSavingsData()
  const setStatus = useGoalStatus()
  const deleteGoal = useDeleteGoal()
  const deleteContribution = useDeleteContribution()

  const [goalFormOpen, setGoalFormOpen] = useState(false)
  const [editing, setEditing] = useState<SavingsGoal | null>(null)
  const [deleting, setDeleting] = useState<SavingsGoal | null>(null)
  const [contribution, setContribution] = useState<{
    goal: SavingsGoalProgress
    kind: ContributionKind
  } | null>(null)

  const goals = data?.goals ?? []
  const contributions = data?.contributions ?? []

  const byGoal = useMemo(() => {
    const map = new Map<string, SavingsContribution[]>()
    for (const row of contributions) {
      const list = map.get(row.goal_id) ?? []
      list.push(row)
      map.set(row.goal_id, list)
    }
    return map
  }, [contributions])

  const progress = useMemo(
    () =>
      goals
        .map((goal) => deriveGoalProgress(goal, byGoal.get(goal.id) ?? []))
        .sort(
          (left, right) =>
            Number(left.status !== 'active') - Number(right.status !== 'active') ||
            left.name.localeCompare(right.name),
        ),
    [goals, byGoal],
  )

  const summary = goalsSummary(progress)
  const activeGoals = progress.filter((goal) => goal.status === 'active' || goal.status === 'paused')
  const closedGoals = progress.filter(
    (goal) => goal.status === 'completed' || goal.status === 'archived',
  )

  const changeStatus = async (goal: SavingsGoal, status: 'active' | 'paused' | 'completed' | 'archived') => {
    try {
      await setStatus.mutateAsync({ id: goal.id, status })
    } catch (statusError) {
      toast.error(describeError(statusError, 'Could not update this goal.'))
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteGoal.mutateAsync(deleting.id)
      setDeleting(null)
    } catch (deleteError) {
      toast.error(describeError(deleteError, 'Could not remove this goal.'))
    }
  }

  const renderGoal = (goal: (typeof progress)[number]) => {
    const history = sortContributions(byGoal.get(goal.id) ?? []).slice(0, 3)
    const tone =
      goal.status === 'completed'
        ? 'positive'
        : goal.status === 'paused'
          ? 'caution'
          : goal.status === 'archived'
            ? 'neutral'
            : 'brand'
    const statusLabel =
      goal.status === 'completed'
        ? t('planning.completed')
        : goal.status === 'paused'
          ? t('planning.paused')
          : goal.status === 'archived'
            ? t('planning.archived')
            : t('planning.active')

    return (
      <Card key={goal.id}>
        <CardHeader
          title={goal.name}
          description={goal.description ?? undefined}
          action={<Badge tone={tone}>{statusLabel}</Badge>}
        />
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="tabular-nums font-semibold text-ink">
                {format(goal.saved_amount)} / {format(goal.target_amount)}
              </span>
              <span className="text-ink-muted">{percentLabel(goal.progress_percentage)}</span>
            </div>
            <Progress
              value={goal.progress_percentage}
              tone={goal.progress_percentage >= 100 ? 'positive' : 'brand'}
              label={goal.name}
            />
          </div>

          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-xs text-ink-muted">{t('savings.remaining')}</dt>
              <dd className="font-medium tabular-nums text-ink">{format(goal.remaining_amount)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">{t('savings.targetDate')}</dt>
              <dd className="font-medium text-ink">
                {goal.target_date ? formatDate(goal.target_date) : '—'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              leftIcon={<Plus className="size-4" />}
              onClick={() => setContribution({ goal, kind: 'deposit' })}
            >
              {t('savings.add')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Minus className="size-4" />}
              onClick={() => setContribution({ goal, kind: 'withdrawal' })}
            >
              {t('savings.withdraw')}
            </Button>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            {goal.status === 'active' ? (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Pause className="size-4" />}
                isLoading={setStatus.isPending}
                onClick={() => void changeStatus(goal, 'paused')}
              >
                {t('recurring.pause')}
              </Button>
            ) : null}
            {goal.status === 'paused' ? (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Play className="size-4" />}
                isLoading={setStatus.isPending}
                onClick={() => void changeStatus(goal, 'active')}
              >
                {t('recurring.resume')}
              </Button>
            ) : null}
            {goal.status !== 'completed' && goal.status !== 'archived' ? (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Check className="size-4" />}
                onClick={() => void changeStatus(goal, 'completed')}
              >
                {t('savings.complete')}
              </Button>
            ) : null}
            {goal.status !== 'archived' ? (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Archive className="size-4" />}
                onClick={() => void changeStatus(goal, 'archived')}
              >
                {t('savings.archive')}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(goal)
                setGoalFormOpen(true)
              }}
            >
              {t('common.edit')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-critical"
              leftIcon={<Trash2 className="size-4" />}
              onClick={() => setDeleting(goal)}
            >
              {t('common.delete')}
            </Button>
          </div>

          <div className="border-t border-line pt-3">
            <p className="text-xs font-medium text-ink-muted">{t('savings.history')}</p>
            {history.length === 0 ? (
              <p className="mt-1 text-xs text-ink-subtle">{t('savings.noContributions')}</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {history.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink-muted">
                      {formatDate(row.contribution_date)} · {format(row.amount)}
                    </span>
                    <span className="flex items-center gap-2">
                      <Badge tone={row.kind === 'deposit' ? 'positive' : 'neutral'}>
                        {row.kind === 'deposit' ? t('savings.deposit') : t('savings.withdraw')}
                      </Badge>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`${t('common.delete')} ${format(row.amount)}`}
                        isLoading={deleteContribution.isPending}
                        onClick={() => void deleteContribution.mutateAsync(row.id)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.savings')}
        description={t('savings.description')}
        actions={
          <Button
            leftIcon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null)
              setGoalFormOpen(true)
            }}
          >
            {t('savings.new')}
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
        <PageLoading cards={3} rows={2} />
      ) : isError ? (
        <ErrorState error={error} title="Could not load goals" onRetry={() => void refetch()} />
      ) : progress.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState
            title={t('savings.empty')}
            description={t('savings.emptyDesc')}
            icon={Target}
            action={
              <Button leftIcon={<Plus className="size-4" />} onClick={() => setGoalFormOpen(true)}>
                {t('savings.new')}
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs text-ink-muted">{t('savings.target')}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{format(summary.target)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-ink-muted">{t('savings.saved')}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{format(summary.saved)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-ink-muted">{t('savings.remaining')}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{format(summary.remaining)}</p>
            </Card>
          </div>

          {activeGoals.length > 0 ? (
            <section aria-labelledby="active-goals">
              <h2 id="active-goals" className="mb-3 text-sm font-semibold text-ink">
                {t('nav.savings')}
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">{activeGoals.map(renderGoal)}</div>
            </section>
          ) : null}

          {closedGoals.length > 0 ? (
            <section aria-labelledby="closed-goals">
              <h2 id="closed-goals" className="mb-3 text-sm font-semibold text-ink">
                {t('planning.completed')}
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">{closedGoals.map(renderGoal)}</div>
            </section>
          ) : null}
        </>
      )}

      <GoalForm open={goalFormOpen} onClose={() => setGoalFormOpen(false)} goal={editing} />

      <ContributionForm
        open={Boolean(contribution)}
        onClose={() => setContribution(null)}
        goal={contribution?.goal ?? null}
        available={contribution?.goal.saved_amount ?? 0}
        kind={contribution?.kind ?? 'deposit'}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('common.delete')}
        description={deleting?.name}
        isPending={deleteGoal.isPending}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
