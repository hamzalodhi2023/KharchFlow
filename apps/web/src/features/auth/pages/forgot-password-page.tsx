import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { AlertCircle, MailCheck } from 'lucide-react'
import { forgotPasswordSchema, type ForgotPasswordInput } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { describeError } from '@/lib/errors'
import { requestPasswordReset } from '../api'
import { AuthShell } from '../components/auth-shell'

export function ForgotPasswordPage() {
  const [formError, setFormError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await requestPasswordReset(values)
      // Always report success: revealing whether an address exists would leak
      // account membership.
      setSentTo(values.email)
    } catch (error) {
      setFormError(describeError(error, 'Could not send the reset email.'))
    }
  })

  return (
    <AuthShell
      title="Reset your password"
      description="We will email you a link to choose a new password."
      footer={
        <Link to="/sign-in" className="font-medium text-brand hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sentTo ? (
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2 text-brand">
            <MailCheck className="size-5" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink">Check your inbox</p>
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            If an account exists for <span className="font-medium text-ink">{sentTo}</span>, a reset link is on
            its way. The link opens a page where you can set a new password.
          </p>
          <Button variant="outline" className="mt-4 w-full" onClick={() => setSentTo(null)}>
            Send to a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {formError ? (
            <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{formError}</p>
            </div>
          ) : null}

          <Field label="Email" htmlFor="email" error={errors.email?.message} required>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              invalid={Boolean(errors.email)}
              {...register('email')}
            />
          </Field>

          <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
