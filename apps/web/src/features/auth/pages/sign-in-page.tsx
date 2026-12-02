import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import { loginSchema, type LoginInput } from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { describeError } from '@/lib/errors'
import { resendConfirmation, signIn } from '../api'
import { AuthShell } from '../components/auth-shell'

export function SignInPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [formError, setFormError] = useState<string | null>(null)
  const [canResend, setCanResend] = useState(false)
  const [resending, setResending] = useState(false)

  const from = (location.state as { from?: string } | null)?.from

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    setCanResend(false)
    try {
      await signIn(values)
      toast.success('Welcome back')
      navigate(from && from.startsWith('/') ? from : '/dashboard', { replace: true })
    } catch (error) {
      const message = describeError(error, 'Could not sign in.')
      setFormError(message)
      setCanResend(/confirm your email/i.test(message))
    }
  })

  const handleResend = async () => {
    const email = getValues('email')
    if (!email) return
    setResending(true)
    try {
      await resendConfirmation(email)
      toast.success('Confirmation email sent. Check your inbox.')
    } catch (error) {
      toast.error(describeError(error, 'Could not send the confirmation email.'))
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthShell
      title="Sign in to KharchFlow"
      description="Enter your email and password to open your dashboard."
      footer={
        <>
          New to KharchFlow?{' '}
          <Link to="/sign-up" className="font-medium text-brand hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p>{formError}</p>
              {canResend ? (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="mt-1 font-medium underline underline-offset-2 disabled:opacity-60"
                >
                  {resending ? 'Sending…' : 'Resend confirmation email'}
                </button>
              ) : null}
            </div>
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

        <Field label="Password" htmlFor="password" error={errors.password?.message} required>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="Your password"
            invalid={Boolean(errors.password)}
            {...register('password')}
          />
        </Field>

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-medium text-brand hover:underline">
            Forgot your password?
          </Link>
        </div>

        <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthShell>
  )
}
