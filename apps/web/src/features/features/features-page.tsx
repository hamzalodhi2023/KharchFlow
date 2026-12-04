import {
  ArrowLeftRight,
  BarChart3,
  FileSpreadsheet,
  Landmark,
  PiggyBank,
  RefreshCw,
  ShieldCheck,
  Tags,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Navbar } from '@/components/layout/navbar'
import { Footer } from '@/components/layout/footer'
import { buttonStyles } from '@/components/ui/button'
import { useSEO } from '@/hooks/use-seo'
import {
  organizationJsonLd,
  softwareApplicationJsonLd,
  websiteJsonLd,
} from '@/lib/structured-data'

const FEATURES = [
  {
    icon: Landmark,
    title: 'Every account in one view',
    body: 'Cash, bank accounts and digital wallets with balances derived from your opening balance plus income, expenses and transfers.',
  },
  {
    icon: PiggyBank,
    title: 'Budgets that hold up',
    body: 'Set a monthly limit per category or a total spending cap. See what is left and get warned before you overspend.',
  },
  {
    icon: BarChart3,
    title: 'Analytics you can trust',
    body: 'Trends, category breakdowns and savings rates computed by the database, so the numbers always reconcile.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Transfers stay neutral',
    body: 'Moving money between your own accounts never inflates income or expenses.',
  },
  {
    icon: Tags,
    title: 'Categories that fit your life',
    body: 'Sensible defaults plus custom categories with colours and icons. Deleting a category lets you reassign its transactions.',
  },
  {
    icon: RefreshCw,
    title: 'Recurring payments and bills',
    body: 'Schedule rent, salary or any regular payment. Each occurrence is created exactly once, with due-date reminders.',
  },
  {
    icon: ShieldCheck,
    title: 'Private by construction',
    body: 'Row-level security on every table, enforced by Postgres. No bank credentials, ever.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Exports on demand',
    body: 'Download any date range as CSV. Exports contain only your own records and never leave your project.',
  },
]

export function FeaturesPage() {
  useSEO({
    title: 'Features — KharchFlow Free Personal Finance Manager',
    description:
      'Accounts, budgets, analytics, recurring payments, categories and CSV exports: every KharchFlow feature, free and private by design.',
    canonical: 'https://kharchflow.vercel.app/features',
    jsonLd: [websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd],
  })

  return (
    <div className="min-h-dvh bg-canvas">
      <Navbar />

      <main>
        <section className="border-b border-line bg-surface">
          <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:py-16">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">Features</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                Built around how money actually moves
              </h1>
              <p className="mt-4 text-base leading-relaxed text-ink-muted">
                Income, expenses and transfers are handled as different things, because mixing them is
                how budgets quietly go wrong. Everything below is included in the free plan.
              </p>
            </div>
          </div>
        </section>

        <section aria-label="KharchFlow features" className="mx-auto w-full max-w-6xl px-5 py-14">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-card border border-line bg-surface/70 p-5 transition-colors hover:border-line-strong"
              >
                <span className="inline-flex rounded-xl bg-brand-soft p-2 text-brand">
                  <feature.icon className="size-5" aria-hidden="true" />
                </span>
                <h2 className="mt-3 text-sm font-semibold text-ink">{feature.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{feature.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-col items-start gap-4 rounded-card border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <h2 className="text-lg font-semibold text-ink">See how it fits together</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Walk through setup, daily recording and the dashboard in three steps.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/how-it-works" className={buttonStyles({})}>
                How it works
              </Link>
              <Link to="/sign-up" className={buttonStyles({ variant: 'outline' })}>
                Get started
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
