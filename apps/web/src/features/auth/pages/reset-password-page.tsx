import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AlertCircle, ShieldAlert } from 'lucide-react'
import { resetPasswordSchema, type ResetPasswordInput } from '@spendwise/shared'
import { Button, buttonStyles } from '@/components/ui/button'
import { Field } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { LoadingState } from '@/components/common/loading-state'
import { describeError } from '@/lib/errors'
import { setNewPassword } from '../api'
import { useAuth } from '../auth-context'
import { AuthShell } from '../components/auth-shell'

export function ResetPasswordPage() {
  const { status } = useAuth()
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirm_password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await setNewPassword(values.password)
      toast.success('Password updated. You are signed in.')
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setFormError(describeError(error, 'Could not update your password.'))
    }
  })

  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <LoadingState label="Verifying your reset link…" />
      </div>
    )
  }

  if (status !== 'authenticated') {
    return (
      <AuthShell
        title="Reset link is not valid"
        description="This link has expired or was already used."
        footer={
          <Link to="/sign-in" className="font-medium text-brand hover:underline">
            Back to sign in
          </Link>
        }
      >
        <div className="rounded-xl border border-caution/30 bg-caution-soft p-5">
          <div className="flex items-center gap-2 text-caution">
            <ShieldAlert className="size-5" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink">Request a new link</p>
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            Password reset links can only be used once. Request a fresh email and open the newest link.
          </p>
          <Link to="/forgot-password" className={buttonStyles({ className: 'mt-4 w-full' })}>
            Send a new reset link
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Choose a new password"
      description="Your new password must be at least 8 characters and include a letter and a number."
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label="New password" htmlFor="password" error={errors.password?.message} required>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            placeholder="New password"
            invalid={Boolean(errors.password)}
            {...register('password')}
          />
        </Field>

        <Field
          label="Confirm new password"
          htmlFor="confirm_password"
          error={errors.confirm_password?.message}
          required
        >
          <PasswordInput
            id="confirm_password"
            autoComplete="new-password"
            placeholder="Repeat the new password"
            invalid={Boolean(errors.confirm_password)}
            {...register('confirm_password')}
          />
        </Field>

        <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthShell>
  )
}
