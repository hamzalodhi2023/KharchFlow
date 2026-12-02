import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertCircle, LogOut } from 'lucide-react'
import {
  CURRENCIES,
  SUPPORTED_TIMEZONES,
  changePasswordSchema,
  profileSettingsSchema,
  type ChangePasswordInput,
  type ProfileSettingsInput,
} from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Field, Input, Select } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/layout/page-header'
import { useAuth } from '@/features/auth/auth-context'
import { useProfileQuery, useUpdateProfile } from '@/features/auth/hooks'
import { signOutSafely } from '@/features/auth/sign-out'
import { changePassword, deleteAccount } from '@/services/profile'
import { DeleteAccountCard } from './components/delete-account-card'
import { AppLockCard } from './components/app-lock-card'
import { InstallAppCard } from './components/install-app-card'
import { NotificationSoundCard } from './components/notification-sound-card'
import { ThemePicker } from './components/theme-picker'
import { LanguageCard } from './components/language-card'
import { useI18n } from '@/i18n'
import { formatDate } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/cn'

type TabKey = 'profile' | 'preferences' | 'security'

const TABS: { key: TabKey; labelKey: 'settings.profile' | 'settings.preferences' | 'settings.security' }[] = [
  { key: 'profile', labelKey: 'settings.profile' },
  { key: 'preferences', labelKey: 'settings.preferences' },
  { key: 'security', labelKey: 'settings.security' },
]

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const tab: TabKey = requestedTab === 'preferences' || requestedTab === 'security' ? requestedTab : 'profile'

  const { user } = useAuth()
  // The profile is cached on this device, so the shell never waits for Supabase
  // and never blocks on a failed request. Only the profile form uses the row.
  const { data: profile, isLoading, isError } = useProfileQuery()
  const updateProfile = useUpdateProfile()
  const navigate = useNavigate()
  const client = useQueryClient()
  const { t } = useI18n()

  const [profileError, setProfileError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  const profileForm = useForm<ProfileSettingsInput>({
    resolver: zodResolver(profileSettingsSchema),
    defaultValues: { full_name: '', preferred_currency: 'PKR', timezone: 'Asia/Karachi' },
  })

  const preferencesForm = useForm<ProfileSettingsInput>({
    resolver: zodResolver(profileSettingsSchema),
    defaultValues: { full_name: '', preferred_currency: 'PKR', timezone: 'Asia/Karachi' },
  })

  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  })

  useEffect(() => {
    if (!profile) return
    const values = {
      full_name: profile.full_name,
      preferred_currency: profile.preferred_currency,
      timezone: profile.timezone,
    }
    profileForm.reset(values)
    preferencesForm.reset(values)
  }, [profile, profileForm, preferencesForm])

  const submitProfile = profileForm.handleSubmit(async (values) => {
    setProfileError(null)
    try {
      await updateProfile.mutateAsync(values)
      toast.success('Profile updated')
    } catch (updateError) {
      setProfileError(describeError(updateError, 'Could not save your profile.'))
    }
  })

  const submitPreferences = preferencesForm.handleSubmit(async (values) => {
    setProfileError(null)
    try {
      await updateProfile.mutateAsync(values)
      toast.success('Preferences saved')
    } catch (updateError) {
      setProfileError(describeError(updateError, 'Could not save your preferences.'))
    }
  })

  const submitPassword = passwordForm.handleSubmit(async (values) => {
    setPasswordError(null)
    try {
      await changePassword(values.current_password, values.new_password)
      passwordForm.reset({ current_password: '', new_password: '', confirm_password: '' })
      toast.success('Password changed')
    } catch (passwordChangeError) {
      setPasswordError(describeError(passwordChangeError, 'Could not change your password.'))
    }
  })

  const handleSignOut = async () => {
    try {
      const { pending } = await signOutSafely()
      client.clear()
      navigate('/sign-in', { replace: true })
      if (pending > 0) {
        toast.warning(
          `${pending} ${pending === 1 ? 'change is' : 'changes are'} saved on this device and will sync after you sign in again.`,
        )
      } else {
        toast.success('Signed out')
      }
    } catch (signOutError) {
      toast.error(describeError(signOutError, 'Could not sign out.'))
    }
  }

  const handleDeleteAccount = async (currentPassword: string) => {
    await deleteAccount(currentPassword)
    // The session is already invalid server-side; drop cached rows before leaving.
    client.clear()
    navigate('/', { replace: true })
    toast.success('Your account was permanently deleted.')
  }

  const selectTab = (next: TabKey) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'profile') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  return (
    <div className="space-y-5" aria-busy={isLoading || undefined}>
      <PageHeader title={t('settings.title')} description={t('settings.description')} />

      {isError ? (
        <div
          className="flex items-start gap-2 rounded-lg border border-caution/25 bg-caution-soft px-3 py-2 text-sm text-caution"
          role="alert"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Your profile could not be refreshed. Preferences saved on this device still work, and
            the form keeps the last copy from this device.
          </p>
        </div>
      ) : null}

      <div className="flex gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1" role="tablist" aria-label={t('settings.title')}>
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            aria-controls={`panel-${item.key}`}
            id={`tab-${item.key}`}
            onClick={() => selectTab(item.key)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
        'shrink-0',
              tab === item.key ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:text-ink',
            )}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      {tab === 'profile' ? (
        <Card id="panel-profile" role="tabpanel" aria-labelledby="tab-profile">
          <CardHeader title={t('settings.profile')} description="This is the name shown across KharchFlow." />
          <CardContent>
            <form onSubmit={submitProfile} className="space-y-4" noValidate>
              {profileError ? (
                <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>{profileError}</p>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Full name"
                  htmlFor="settings-full-name"
                  error={profileForm.formState.errors.full_name?.message}
                  required
                >
                  <Input
                    id="settings-full-name"
                    autoComplete="name"
                    invalid={Boolean(profileForm.formState.errors.full_name)}
                    {...profileForm.register('full_name')}
                  />
                </Field>

                <Field label="Email" htmlFor="settings-email" hint="Email changes are handled through secure authentication.">
                  <Input id="settings-email" value={profile?.email ?? user?.email ?? ''} readOnly disabled />
                </Field>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <Badge tone="neutral">
                  Member since {profile ? formatDate(profile.created_at.slice(0, 10)) : '—'}
                </Badge>
                <span>Email confirmation is managed securely.</span>
              </div>

              <Button type="submit" isLoading={updateProfile.isPending}>
                Save profile
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'preferences' ? (
        <div id="panel-preferences" role="tabpanel" aria-labelledby="tab-preferences" className="space-y-4">
          <LanguageCard />

          <Card>
            <CardHeader
              title={t('settings.appearance')}
              description="Five light palettes, five dark palettes — stored on this device."
            />
            <CardContent>
              <ThemePicker />
              <p className="mt-3 text-xs text-ink-subtle">
                The database has no theme column, so this preference stays in your browser and is
                restored on every device where you choose it.
              </p>
            </CardContent>
          </Card>

          <NotificationSoundCard />

          <InstallAppCard />

          <Card>
            <CardHeader
              title={t('settings.currencyTimezone')}
              description="Stored on your profile and used to format every amount."
            />
            <CardContent>
              <form onSubmit={submitPreferences} className="space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Preferred currency"
                    htmlFor="settings-currency"
                    error={preferencesForm.formState.errors.preferred_currency?.message}
                    required
                  >
                    <Select
                      id="settings-currency"
                      invalid={Boolean(preferencesForm.formState.errors.preferred_currency)}
                      {...preferencesForm.register('preferred_currency')}
                    >
                      {CURRENCIES.map((currency) => (
                        <option key={currency.code} value={currency.code}>
                          {currency.code} — {currency.label}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field
                    label="Timezone"
                    htmlFor="settings-timezone"
                    error={preferencesForm.formState.errors.timezone?.message}
                    required
                  >
                    <Select
                      id="settings-timezone"
                      invalid={Boolean(preferencesForm.formState.errors.timezone)}
                      {...preferencesForm.register('timezone')}
                    >
                      {SUPPORTED_TIMEZONES.map((zone) => (
                        <option key={zone} value={zone}>
                          {zone}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>

                <p className="text-xs text-ink-subtle">
                  Amounts are displayed in this currency exactly as stored — KharchFlow does no currency
                  conversion.
                </p>

                <Button type="submit" isLoading={updateProfile.isPending}>
                  {t('settings.savePreferences')}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'security' ? (
        <div id="panel-security" role="tabpanel" aria-labelledby="tab-security" className="space-y-4">
          <AppLockCard />

          <Card>
            <CardHeader title={t('settings.changePassword')} description="Confirm your current password first." />
            <CardContent>
              <form onSubmit={submitPassword} className="space-y-4" noValidate>
                {passwordError ? (
                  <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <p>{passwordError}</p>
                  </div>
                ) : null}

                <Field
                  label="Current password"
                  htmlFor="current-password"
                  error={passwordForm.formState.errors.current_password?.message}
                  required
                >
                  <PasswordInput
                    id="current-password"
                    autoComplete="current-password"
                    invalid={Boolean(passwordForm.formState.errors.current_password)}
                    {...passwordForm.register('current_password')}
                  />
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="New password"
                    htmlFor="new-password"
                    error={passwordForm.formState.errors.new_password?.message}
                    required
                  >
                    <PasswordInput
                      id="new-password"
                      autoComplete="new-password"
                      invalid={Boolean(passwordForm.formState.errors.new_password)}
                      {...passwordForm.register('new_password')}
                    />
                  </Field>

                  <Field
                    label="Confirm new password"
                    htmlFor="confirm-new-password"
                    error={passwordForm.formState.errors.confirm_password?.message}
                    required
                  >
                    <PasswordInput
                      id="confirm-new-password"
                      autoComplete="new-password"
                      invalid={Boolean(passwordForm.formState.errors.confirm_password)}
                      {...passwordForm.register('confirm_password')}
                    />
                  </Field>
                </div>

                <Button type="submit" isLoading={passwordForm.formState.isSubmitting}>
                  Update password
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Session" description="Sign out of KharchFlow on this device." />
            <CardContent>
              <Button variant="outline" onClick={handleSignOut} leftIcon={<LogOut className="size-4" />}>
                Sign out
              </Button>
            </CardContent>
          </Card>

          <DeleteAccountCard onDelete={handleDeleteAccount} />
        </div>
      ) : null}
    </div>
  )
}
