import {
  ArrowRight,
  BarChart3,
  Check,
  FileSpreadsheet,
  Github,
  Globe,
  Landmark,
  Linkedin,
  LockKeyhole,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  Tags,
  ArrowLeftRight,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Brand } from '@/components/common/brand'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { Badge } from '@/components/ui/badge'
import { buttonStyles } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { useSEO } from '@/hooks/use-seo'
import { websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd } from '@/lib/structured-data'
import { LandingPreview } from './landing-preview'

const FEATURES = [
  {
    icon: Landmark,
    title: 'Every account in one view',
    body: 'Cash, bank and digital wallets with live balances that include income, expenses and transfers.',
  },
  {
    icon: PiggyBank,
    title: 'Budgets that hold up',
    body: 'Set a monthly limit per category, see what is left, and get warned before you overspend.',
  },
  {
    icon: BarChart3,
    title: 'Analytics you can trust',
    body: 'Trends, category breakdowns and savings rates computed by the database, not by guesswork.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Transfers stay neutral',
    body: 'Moving money between your own accounts never inflates income or expenses.',
  },
  {
    icon: Tags,
    title: 'Your own categories',
    body: 'Fifteen sensible defaults, plus custom categories with colours and icons that mean something to you.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Exports on demand',
    body: 'Download any date range as CSV for your accountant, or keep it as a snapshot.',
  },
]

const STEPS = [
  {
    title: 'Add your accounts',
    body: 'Start with cash in hand, your bank account and any wallets, then enter the opening balance.',
  },
  {
    title: 'Record what happens',
    body: 'Log income and expenses in seconds, or transfer between accounts without double counting.',
  },
  {
    title: 'Let the numbers talk',
    body: 'Open the dashboard to see balances, budget progress and where your money actually went.',
  },
]

export function LandingPage() {
  useSEO({
    title: 'Free Expense Tracker & Budget Planner | KharchFlow',
    description:
      'KharchFlow is a free expense tracker and monthly budget planner for income and expense tracking, savings goals and offline use on any device.',
    canonical: 'https://kharchflow.vercel.app/',
    jsonLd: [websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd],
  })

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
          <Brand />
          <nav className="hidden items-center gap-6 text-sm text-ink-muted md:flex" aria-label="Landing">
            <a href="#features" className="transition-colors hover:text-ink">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-ink">
              How it works
            </a>
            <a href="#security" className="transition-colors hover:text-ink">
              Security
            </a>
            <Link to="/about" className="transition-colors hover:text-ink">
              About
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle className="hidden sm:inline-flex" />
            <Link
              to="/sign-in"
              className={cn(buttonStyles({ variant: 'ghost', size: 'sm' }), 'hidden sm:inline-flex')}
            >
              Sign in
            </Link>
            <Link to="/sign-up" className={buttonStyles({ size: 'sm' })}>
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
          <div>
            <Badge tone="brand" className="gap-1.5">
              <Sparkles className="size-3" aria-hidden="true" />
              Personal finance, without the spreadsheet
            </Badge>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl">
              Every rupee,
              <br />
              <span className="text-brand">accounted for.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted">
              KharchFlow is a free expense tracker that brings your accounts, income and spending into
              one clear picture, so you know what is left before you spend it — not after.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link to="/sign-up" className={buttonStyles({ size: 'lg' })}>
                Get started
                <ArrowRight data-flip-icon className="size-4" aria-hidden="true" />
              </Link>
              <Link to="/sign-in" className={buttonStyles({ variant: 'outline', size: 'lg' })}>
                Sign in
              </Link>
            </div>

            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-muted">
              {['Free to start', 'No card required', 'Works offline', 'Your data stays in your project'].map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <Check className="size-3.5 text-brand" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <LandingPreview />
        </section>

        <section id="features" aria-labelledby="features-heading" className="border-y border-line bg-surface">
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">Features</p>
              <h2 id="features-heading" className="mt-2 text-2xl font-semibold text-ink sm:text-3xl">
                Built around how money actually moves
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

            <div id="budget-management" className="mt-10 rounded-card border border-line bg-canvas/40 p-6 sm:p-7">
              <h2 className="text-xl font-semibold text-ink sm:text-2xl">
                Budget management with a monthly budget planner built in
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                Give every category a monthly limit, watch what is left as the month goes on, and get
                warned before you overspend. KharchFlow keeps working offline too: the numbers you
                already have stay on this device, and any changes sync once you reconnect.
              </p>
            </div>
          </div>
        </section>

        <section id="how-it-works" aria-labelledby="how-heading" className="mx-auto w-full max-w-6xl px-5 py-16">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">How it works</p>
              <h2 id="how-heading" className="mt-2 text-2xl font-semibold text-ink sm:text-3xl">
                Set up once, stay current in minutes a week
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                KharchFlow is not a bank connection puzzle. You record what happened, and the database
                derives balances, budget usage and analytics consistently. Learn more in the{' '}
                <Link
                  to="/about"
                  className="font-medium text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand"
                >
                  KharchFlow feature overview
                </Link>
                .
              </p>
            </div>

            <ol className="space-y-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-3 rounded-card border border-line bg-surface p-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1 text-sm text-ink-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="security" aria-labelledby="security-heading" className="px-5 pb-16">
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
                  KharchFlow does not hold your money and never asks for bank credentials. Every query is
                  limited to the signed-in user at the database layer through row-level security.
                </p>
              </div>

              <ul className="space-y-3">
                {[
                  'Row-level security on every table, enforced by Postgres',
                  'No service-role or secret keys in the browser',
                  'Sessions managed securely with automatic refresh',
                  'CSV exports contain only your own records',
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

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Brand />
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-ink-muted">
              A personal finance manager for people who want the numbers to add up.
            </p>
          </div>

          <div className="flex gap-12 text-xs">
            <div>
              <p className="font-semibold text-ink">Product</p>
              <ul className="mt-2 space-y-1.5 text-ink-muted">
                <li>
                  <a href="#features" className="transition-colors hover:text-ink">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="transition-colors hover:text-ink">
                    How it works
                  </a>
                </li>
                <li>
                  <a href="#security" className="transition-colors hover:text-ink">
                    Security
                  </a>
                </li>
                <li>
                  <Link to="/about" className="transition-colors hover:text-ink">
                    About
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="font-semibold text-ink">Account</p>
              <ul className="mt-2 space-y-1.5 text-ink-muted">
                <li>
                  <Link to="/sign-in" className="transition-colors hover:text-ink">
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link to="/sign-up" className="transition-colors hover:text-ink">
                    Create account
                  </Link>
                </li>
                <li>
                  <Link to="/forgot-password" className="transition-colors hover:text-ink">
                    Reset password
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto w-full max-w-6xl px-5 py-4 text-xs text-ink-subtle">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
              <p>© {new Date().getFullYear()} KharchFlow. All rights reserved.</p>
              <div className="flex flex-col items-center gap-2 sm:items-end">
                <p className="text-ink-muted">Designed &amp; Developed by Hamza Khan Lodhi</p>
                <div className="flex items-center gap-3">
                  <a
                    href="https://github.com/hamzalodhi2023"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="GitHub profile of Hamza Khan Lodhi"
                    className="text-ink-subtle transition-colors hover:text-ink"
                  >
                    <Github className="size-4" aria-hidden="true" />
                  </a>
                  <a
                    href="https://www.linkedin.com/in/hamzakhanlodhi/"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="LinkedIn profile of Hamza Khan Lodhi"
                    className="text-ink-subtle transition-colors hover:text-ink"
                  >
                    <Linkedin className="size-4" aria-hidden="true" />
                  </a>
                  <a
                    href="https://hamza-khan-lodhi.netlify.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Portfolio of Hamza Khan Lodhi"
                    className="text-ink-subtle transition-colors hover:text-ink"
                  >
                    <Globe className="size-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
