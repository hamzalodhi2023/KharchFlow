import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AlertCircle, MailCheck } from 'lucide-react'
import { registerSchema, type RegisterInput } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { describeError } from '@/lib/errors'
import { resendConfirmation, signUp } from '../api'
import { AuthShell } from '../components/auth-shell'

export function SignUpPage() {
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const [awaitingConfirmation, setAwaitingConfirmation] = useState<string | null>(null)
  const [resending, setResending] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: '', email: '', password: '', confirm_password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      const result = await signUp(values)
      if (result.needsEmailConfirmation) {
        setAwaitingConfirmation(values.email)
        return
      }
      toast.success('Account created')
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setFormError(describeError(error, 'Could not create your account.'))
    }
  })

  const handleResend = async () => {
    if (!awaitingConfirmation) return
    setResending(true)
    try {
      await resendConfirmation(awaitingConfirmation)
      toast.success('Confirmation email sent again.')
    } catch (error) {
      toast.error(describeError(error, 'Could not send the confirmation email.'))
    } finally {
      setResending(false)
    }
  }

  if (awaitingConfirmation) {
    return (
      <AuthShell
        title="Confirm your email"
        description="One more step before your dashboard is ready."
        footer={
          <Link to="/sign-in" className="font-medium text-brand hover:underline">
            Back to sign in
          </Link>
        }
      >
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2 text-brand">
            <MailCheck className="size-5" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink">Check your inbox</p>
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            We sent a confirmation link to <span className="font-medium text-ink">{awaitingConfirmation}</span>.
            Open it to activate your account, then sign in.
          </p>
          <Button variant="outline" className="mt-4 w-full" onClick={handleResend} isLoading={resending}>
            Resend confirmation email
          </Button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Create your KharchFlow account"
      description="Start tracking balances, spending and budgets in minutes."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/sign-in" className="font-medium text-brand hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label="Full name" htmlFor="full_name" error={errors.full_name?.message} required>
          <Input
            id="full_name"
            autoComplete="name"
            placeholder="Ayesha Khan"
            invalid={Boolean(errors.full_name)}
            {...register('full_name')}
          />
        </Field>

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

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          hint="At least 8 characters, with a letter and a number."
          required
        >
          <PasswordInput
            id="password"
            autoComplete="new-password"
            placeholder="Create a password"
            invalid={Boolean(errors.password)}
            {...register('password')}
          />
        </Field>

        <Field
          label="Confirm password"
          htmlFor="confirm_password"
          error={errors.confirm_password?.message}
          required
        >
          <PasswordInput
            id="confirm_password"
            autoComplete="new-password"
            placeholder="Repeat your password"
            invalid={Boolean(errors.confirm_password)}
            {...register('confirm_password')}
          />
        </Field>

        <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthShell>
  )
}
