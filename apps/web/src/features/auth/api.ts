import type { ForgotPasswordInput, LoginInput, RegisterInput } from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { authRedirectUrl } from './redirects'

/**
 * Both email flows land on /auth/callback. Supabase must have that exact URL on
 * its allowlist for local and both production domains; the callback verifies the
 * token and then forwards to the requested in-app path.
 */
function redirectTo(path: string): string {
  return authRedirectUrl(path)
}

export interface SignUpResult {
  needsEmailConfirmation: boolean
}

export async function signIn(input: LoginInput): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  })
  if (error) throw error
}

/**
 * Signs a new user up. When the project requires email confirmation Supabase
 * returns no session, and the UI shows a "check your inbox" state instead of
 * pretending the user is signed in.
 */
export async function signUp(input: RegisterInput): Promise<SignUpResult> {
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { full_name: input.full_name.trim() },
      emailRedirectTo: redirectTo('/auth/callback'),
    },
  })
  if (error) throw error
  return { needsEmailConfirmation: data.session === null }
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(input.email, {
    redirectTo: redirectTo('/auth/callback'),
  })
  if (error) throw error
}

export async function resendConfirmation(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: redirectTo('/auth/callback') },
  })
  if (error) throw error
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}
