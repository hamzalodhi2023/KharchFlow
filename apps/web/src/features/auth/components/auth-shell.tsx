import { ArrowLeft, Check, LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Brand } from '@/components/common/brand'
import { useOnline } from '@/lib/use-online'

interface AuthShellProps {
  title: string
  description: string
  children: ReactNode
  footer?: ReactNode
}

const POINTS = [
  'Track cash, bank and wallet balances in one place',
  'Set category budgets and see exactly what is left',
  'Every record is scoped to your account by row-level security',
]

export function AuthShell({ title, description, children, footer }: AuthShellProps) {
  const online = useOnline()

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand-950 p-10 text-white lg:flex">
        <div
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-brand-500/20 blur-3xl"
          aria-hidden="true"
        />
        <Link to="/" className="relative inline-flex items-center gap-2 text-white" aria-label="SpendWise home">
          <span className="flex size-9 items-center justify-center rounded-xl bg-white/10">
            <LockKeyhole className="size-4" aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold tracking-tight">SpendWise</span>
        </Link>

        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight text-white">
            Know where your money goes, without the spreadsheet.
          </h2>
          <ul className="mt-6 space-y-3">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm text-brand-100">
                <span className="mt-0.5 rounded-full bg-white/10 p-0.5">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-brand-200/80">
          SpendWise stores your data in your own Supabase project.
        </p>
      </aside>

      <main className="flex flex-col px-5 py-8 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between lg:hidden">
          <Brand />
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <Link
            to="/"
            className="mb-6 inline-flex w-fit items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to home
          </Link>

          <h1 className="text-2xl font-semibold text-ink">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-muted">{description}</p>

          {online ? null : (
            <p
              role="status"
              className="mt-4 rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink-muted"
            >
              You are offline. Signing in needs a connection, but anything already saved on this
              device stays available.
            </p>
          )}

          <div className="mt-6">{children}</div>

          {footer ? <div className="mt-6 text-sm text-ink-muted">{footer}</div> : null}
        </div>
      </main>
    </div>
  )
}
