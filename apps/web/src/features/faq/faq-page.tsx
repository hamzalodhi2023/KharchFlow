import { Link } from 'react-router-dom'
import { Navbar } from '@/components/layout/navbar'
import { Footer } from '@/components/layout/footer'
import { buttonStyles } from '@/components/ui/button'
import { useSEO } from '@/hooks/use-seo'
import { PUBLIC_PAGE_SEO } from '@/lib/public-pages'
import { FAQS } from './faq-data'

export function FaqPage() {
  useSEO(PUBLIC_PAGE_SEO['/faq'])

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
