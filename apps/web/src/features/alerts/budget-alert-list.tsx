import type { BudgetAlert } from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useCurrency } from '@/hooks/use-currency'
import { useI18n } from '@/i18n'
import { percentLabel } from '@/lib/money'
import { alertTitle } from './budget-alerts'

export function BudgetAlertList({ alerts }: { alerts: readonly BudgetAlert[] }) {
  const { t } = useI18n()
  const { format } = useCurrency()

  return (
    <section aria-labelledby="budget-alerts" className="space-y-3">
      <div>
        <h2 id="budget-alerts" className="text-sm font-semibold text-ink">
          {t('alerts.title')}
        </h2>
        <p className="mt-0.5 text-xs text-ink-muted">{t('alerts.description')}</p>
      </div>

      {alerts.length === 0 ? (
        <p className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink-muted">
          {t('alerts.none')}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {alerts.map((alert) => (
            <Card key={alert.key}>
              <CardHeader
                title={alertTitle(alert)}
                description={alert.category_name ?? undefined}
                action={
                  <Badge tone={alert.threshold >= 100 ? 'critical' : alert.threshold >= 80 ? 'caution' : 'brand'}>
                    {percentLabel(alert.threshold)}
                  </Badge>
                }
              />
              <CardContent className="space-y-2">
                <Progress
                  value={alert.usage_percentage}
                  tone={alert.threshold >= 100 ? 'critical' : alert.threshold >= 80 ? 'caution' : 'brand'}
                  label={alert.budget_name}
                />
                <div className="flex items-center justify-between text-xs text-ink-muted">
                  <span className="tabular-nums">
                    {format(alert.spent)} / {format(alert.amount)}
                  </span>
                  <span className="tabular-nums">
                    {t('alerts.remaining')}: {format(alert.remaining)}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  )
}
