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

const FAQS = [
  {
    question: 'Is KharchFlow really free?',
    answer:
      'Yes. Creating an account does not require a card, and there are no premium tiers. Account tracking, transactions, budgets, savings goals, bills and analytics are all included.',
  },
  {
    question: 'Do I need to connect my bank account?',
    answer:
      'No. KharchFlow does not support bank connections and never asks for banking credentials. You add accounts with an opening balance and record income and expenses as they happen.',
  },
  {
    question: 'How is my data kept private?',
    answer:
      'Row-level security policies in Postgres scope every query to the signed-in user. No service-role key is present in the browser, and your records stay in your own Supabase project.',
  },
  {
    question: 'Can I use KharchFlow offline?',
    answer:
      'Yes. KharchFlow is installable as a PWA and works offline with cached data. Changes sync once you reconnect to the internet.',
  },
  {
    question: 'How do I export my data?',
    answer:
      'Download any date range as CSV from the Reports page. Exports run through a secure Edge Function and contain only your own records.',
  },
  {
    question: 'Can I delete my account?',
    answer:
      'Yes. Deleting your account removes your data from the database. Export your records as CSV first if you want to keep a copy.',
  },
  {
    question: 'Does KharchFlow sell my data?',
    answer:
      'No. Your financial data is not sold, shared with advertisers or used to build profiles. It stays in your project and is readable only by you.',
  },
  {
    question: 'What happens if I forget my password?',
    answer:
      'Use the "Forgot password" link on the sign-in page. Supabase Auth sends a recovery email that lets you set a new password.',
  },
]

export function FaqPage() {
  useSEO({
    title: 'FAQ — KharchFlow Free Personal Finance Manager',
    description:
      'Answers about KharchFlow pricing, privacy, offline use, CSV exports, account deletion and password recovery.',
    canonical: 'https://kharchflow.vercel.app/faq',
    jsonLd: [websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd],
  })

  return (
    <div className="min-h-dvh bg-canvas">
      <Navbar />

      <main>
        <section className="border-b border-line bg-surface">
          <div className="mx-auto w-full max-w-3xl px-5 py-14 sm:py-16">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">FAQ</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              Frequently asked questions
            </h1>
            <p className="mt-4 text-base leading-relaxed text-ink-muted">
              Common questions about using KharchFlow, data privacy and account management.
            </p>
          </div>
        </section>

        <section aria-labelledby="questions-heading" className="mx-auto w-full max-w-3xl px-5 py-14">
          <h2 id="questions-heading" className="sr-only">
            Questions and answers
          </h2>
          <div className="divide-y divide-line rounded-card border border-line bg-surface">
            {FAQS.map((faq) => (
              <details key={faq.question} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-ink marker:content-none">
                  {faq.question}
                  <span
                    aria-hidden="true"
                    className="text-ink-subtle transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{faq.answer}</p>
              </details>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-muted">Still stuck?</span>
            <Link to="/contact" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              Contact us
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
