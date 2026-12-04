import {
  BarChart3,
  BookOpen,
  FileSpreadsheet,
  Landmark,
  LockKeyhole,
  PiggyBank,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Sparkles,
  Tags,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Navbar } from '@/components/layout/navbar'
import { Footer } from '@/components/layout/footer'
import { Badge } from '@/components/ui/badge'
import { buttonStyles } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useSEO } from '@/hooks/use-seo'
import {
  organizationJsonLd,
  softwareApplicationJsonLd,
  websiteJsonLd,
} from '@/lib/structured-data'

const FEATURES = [
  {
    icon: Landmark,
    title: 'Accounts',
    body: 'Track cash, bank accounts and digital wallets in one place. Balances are derived from opening balances plus income, expenses and transfers — never cached.',
  },
  {
    icon: Wallet,
    title: 'Transactions',
    body: 'Log income, expenses and transfers in seconds. Transfers between your own accounts stay neutral and never inflate income or expenses.',
  },
  {
    icon: PiggyBank,
    title: 'Budgets',
    body: 'Set monthly limits per category or a total spending cap. See what is left, get warned before you overspend, and catch overlapping budgets automatically.',
  },
  {
    icon: Tags,
    title: 'Categories',
    body: 'Fifteen sensible defaults plus custom categories with colours and icons. Reassign transactions when deleting a category.',
  },
  {
    icon: Repeat,
    title: 'Recurring transactions',
    body: 'Schedule rent, salary or any regular payment. KharchFlow creates each occurrence exactly once.',
  },
  {
    icon: BookOpen,
    title: 'Bills',
    body: 'Track bills with due dates, repeat schedules and reminders. Mark them paid and KharchFlow records the expense automatically.',
  },
  {
    icon: PiggyBank,
    title: 'Savings goals',
    body: 'Set a target amount and date, then contribute over time. Track progress toward each goal.',
  },
  {
    icon: BarChart3,
    title: 'Analytics',
    body: 'Trends, category breakdowns and savings rates computed by the database, not by guesswork.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Reports and CSV export',
    body: 'Download any date range as CSV for your accountant, or keep it as a snapshot. Exports run through a secure Edge Function.',
  },
  {
    icon: RefreshCw,
    title: 'Offline and PWA',
    body: 'Works offline with cached data. Install as a PWA on phone or desktop. Changes sync when you reconnect.',
  },
  {
    icon: ShieldCheck,
    title: 'Security',
    body: 'Row-level security on every table, enforced by Postgres. Sessions managed securely. App Lock with PIN and biometrics on your device.',
  },
  {
    icon: Sparkles,
    title: 'Themes and languages',
    body: 'Ten colour palettes and fifteen languages with full RTL support. Your choice is saved on this device.',
  },
]

export function AboutPage() {
  useSEO({
    title: 'About KharchFlow — Free Personal Finance Manager',
    description:
      'Learn about KharchFlow: a free personal finance manager for tracking accounts, transactions, budgets, savings goals and spending analytics.',
    canonical: 'https://kharchflow.vercel.app/about',
    jsonLd: [websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd],
  })

  return (
    <div className="min-h-dvh bg-canvas">
      <Navbar />

      <main>
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-14 lg:py-20">
          <div className="max-w-2xl">
            <Badge tone="brand" className="gap-1.5">
              <Sparkles className="size-3" aria-hidden="true" />
              About KharchFlow
            </Badge>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl">
              A personal finance manager
              <br />
              <span className="text-brand">built for clarity.</span>
            </h1>
            <p className="mt-5 text-base leading-relaxed text-ink-muted">
              KharchFlow helps you track accounts, spending and budgets in one clear picture, so you
              know what is left before you spend it — not after. Every balance, budget and analytic is
              computed by the database, so the numbers always add up.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link to="/sign-up" className={buttonStyles({ size: 'lg' })}>
                Get started
              </Link>
              <Link to="/features" className={buttonStyles({ variant: 'outline', size: 'lg' })}>
                Explore features
              </Link>
            </div>
          </div>
        </section>

        <section id="features" aria-labelledby="features-heading" className="border-y border-line bg-surface">
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">Features</p>
              <h2 id="features-heading" className="mt-2 text-2xl font-semibold text-ink sm:text-3xl">
                Everything you need to manage your money
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                Income, expenses and transfers are handled as different things, because mixing them is
                how budgets quietly go wrong.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-card border border-line bg-canvas/40 p-5 transition-colors hover:border-line-strong"
                >
                  <span className="inline-flex rounded-xl bg-brand-soft p-2 text-brand">
                    <feature.icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-ink">{feature.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="security" aria-labelledby="security-heading" className="px-5 pb-16 pt-16">
          <div className="mx-auto w-full max-w-6xl overflow-hidden rounded-3xl border border-line bg-brand-950 text-white">
            <div className="grid gap-8 p-7 sm:p-10 lg:grid-cols-2 lg:items-center">
              <div>
                <span className="inline-flex rounded-xl bg-white/10 p-2">
                  <ShieldCheck className="size-5" aria-hidden="true" />
                </span>
                <h2 id="security-heading" className="mt-4 text-2xl font-semibold sm:text-3xl">
                  Your records are private by construction
                </h2>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-brand-100">
                  KharchFlow does not hold your money and never asks for bank credentials. Every query
                  is limited to the signed-in user at the database layer through row-level security.
                </p>
              </div>

              <ul className="space-y-3">
                {[
                  'Row-level security on every table, enforced by Postgres',
                  'No service-role or secret keys in the browser',
                  'Sessions managed securely with automatic refresh',
                  'CSV exports contain only your own records',
                  'App Lock with PIN and biometrics on your device',
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-sm text-brand-50"
                  >
                    <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="px-5 pb-20">
          <Card className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-5 p-7 sm:flex-row sm:items-center sm:p-9">
            <div>
              <h2 className="text-xl font-semibold text-ink sm:text-2xl">Ready to see the whole picture?</h2>
              <p className="mt-1.5 text-sm text-ink-muted">
                Create an account and add your first account in under a minute.
              </p>
            </div>
            <div className="flex gap-2">
              <Link to="/sign-up" className={buttonStyles({ size: 'lg' })}>
                Get started
              </Link>
              <Link to="/sign-in" className={buttonStyles({ variant: 'outline', size: 'lg' })}>
                Sign in
              </Link>
            </div>
          </Card>
        </section>
      </main>

      <Footer />
    </div>
  )
}
