import { Globe } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { LOCALES, isLocale, useI18n, type Locale } from '@/i18n'

/**
 * The language preference is a device setting, like the theme: it lives in
 * localStorage, so it is restored on refresh and while offline without a round
 * trip. Switching is instant — no reload — and updates <html lang/dir>.
 */
export function LanguageCard() {
  const { locale, t, setLocale, isRtl } = useI18n()

  const handleChange = (value: string) => {
    if (!isLocale(value)) return
    setLocale(value as Locale)
    toast.success(t('settings.languageSaved'))
  }

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Globe className="size-4 text-ink-muted" aria-hidden="true" />
            {t('settings.language')}
          </span>
        }
        description={t('settings.languageDesc')}
      />
      <CardContent className="space-y-3">
        <label htmlFor="settings-language" className="sr-only">
          {t('settings.language')}
        </label>
        <Select
          id="settings-language"
          value={locale}
          onChange={(event) => handleChange(event.target.value)}
          className="h-9 sm:max-w-xs"
          lang={locale}
        >
          {LOCALES.map((option) => (
            <option key={option.code} value={option.code} lang={option.code}>
              {option.label}
              {option.dir === 'rtl' ? ' · RTL' : ''}
            </option>
          ))}
        </Select>
        <p className="text-xs text-ink-subtle">
          {isRtl ? 'RTL' : 'LTR'} · {locale}
        </p>
      </CardContent>
    </Card>
  )
}
