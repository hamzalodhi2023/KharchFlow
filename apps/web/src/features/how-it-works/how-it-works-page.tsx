import { Check } from 'lucide-react'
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

const STEPS = [
  {
    title: 'Add your accounts',
    body: 'Start with cash in hand, your bank account and any wallets, then enter the opening balance for each one. Balances are derived, never cached.',
  },
  {
    title: 'Record what happens',
    body: 'Log income and expenses in seconds, or transfer between accounts without double counting. Every transaction is categorised and dated.',
  },
  {
    title: 'Let the numbers talk',
    body: 'Open the dashboard to see balances, budget progress and where your money actually went. Trends and analytics arrive automatically.',
  },
]

const PRINCIPLES = [
  {
    title: 'Derived, not entered',
    body: 'Balances come from your transactions, so there is no manual reconciliation to keep up with.',
  },
  {
    title: 'Private by default',
    body: 'Every query is limited to the signed-in user at the database layer through row-level security.',
  },
  {
    title: 'Works offline',
    body: 'Your data stays on your device. Changes sync once you reconnect to the internet.',
  },
  {
    title: 'No bank connections',
    body: 'You never share banking credentials. Accounts are added manually with an opening balance.',
  },
]

export function HowItWorksPage() {
  useSEO({
    title: 'How It Works — KharchFlow Free Personal Finance Manager',
    description:
      'Add accounts, record transactions and let the database derive balances, budget progress and analytics. KharchFlow setup takes a minute.',
    canonical: 'https://kharchflow.vercel.app/how-it-works',
    jsonLd: [websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd],
  })

  return (
    <div className="min-h-dvh bg-canvas">
      <Navbar />

      <main>
        <section className="border-b border-line bg-surface">
          <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:py-16">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">How it works</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                Set up once, stay current in minutes a week
              </h1>
              <p className="mt-4 text-base leading-relaxed text-ink-muted">
                KharchFlow is not a bank connection puzzle. You record what happened, and the database
                derives balances, budget usage and analytics consistently.
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="steps-heading" className="mx-auto w-full max-w-6xl px-5 py-14">
          <h2 id="steps-heading" className="text-xl font-semibold text-ink">
            Three steps to a clear picture
          </h2>
          <ol className="mt-6 grid gap-4 lg:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-card border border-line bg-surface p-5">
                <span className="flex size-8 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                  {index + 1}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-ink">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="principles-heading" className="border-y border-line bg-surface">
          <div className="mx-auto w-full max-w-6xl px-5 py-14">
            <div className="max-w-2xl">
              <h2 id="principles-heading" className="text-xl font-semibold text-ink">
                What stays constant
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                These rules hold on every page and every device.
              </p>
            </div>

            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {PRINCIPLES.map((principle) => (
                <li key={principle.title} className="flex gap-3 rounded-card border border-line bg-canvas/40 p-5">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{principle.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">{principle.body}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap gap-2">
              <Link to="/sign-up" className={buttonStyles({})}>
                Get started
              </Link>
              <Link to="/security" className={buttonStyles({ variant: 'outline' })}>
                Read about security
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
