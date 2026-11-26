import { DEFAULT_CURRENCY } from '@spendwise/shared'
import { formatMoney } from '@/lib/money'
import { useProfileQuery } from '@/features/auth/hooks'

/**
 * Formats money with the currency stored on the user's profile. The profile is
 * the only persisted preference the schema supports, so every screen shares it.
 */
export function useCurrency() {
  const { data: profile } = useProfileQuery()
  const currency = profile?.preferred_currency ?? DEFAULT_CURRENCY

  return {
    currency,
    format: (value: number | null | undefined) => formatMoney(value, currency),
    formatCompact: (value: number | null | undefined) => formatMoney(value, currency, true),
  }
}
