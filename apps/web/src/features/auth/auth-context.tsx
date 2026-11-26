import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { queryClient } from '@/lib/query-client'
import { supabase } from '@/lib/supabase'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

interface AuthContextValue {
  status: AuthStatus
  session: Session | null
  user: User | null
}

const AuthContext = createContext<AuthContextValue | null>(null)

/**
 * Session state lives in one place. Supabase persists and refreshes the token;
 * this provider only mirrors it for rendering and route guards.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ status: AuthStatus; session: Session | null }>({
    status: 'loading',
    session: null,
  })

  useEffect(() => {
    let active = true

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setState({ status: data.session ? 'authenticated' : 'anonymous', session: data.session })
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        // Never leave another account's cached data behind.
        queryClient.clear()
      }
      setState({ status: session ? 'authenticated' : 'anonymous', session })
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ status: state.status, session: state.session, user: state.session?.user ?? null }),
    [state],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
