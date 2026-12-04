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

/**
 * Contact details for the developer and owner of KharchFlow. Only verified
 * details live here: the address is the committer identity on this repository
 * and the profiles are the ones already published in the footer and
 * structured data.
 */
const CONTACT_DETAILS = [
  {
    label: 'Email',
    value: 'hamzalodhi2023@gmail.com',
    href: 'mailto:hamzalodhi2023@gmail.com',
    hint: 'Best for support, feedback and security reports.',
  },
  {
    label: 'LinkedIn',
    value: 'in/hamzakhanlodhi',
    href: 'https://www.linkedin.com/in/hamzakhanlodhi/',
    hint: 'Professional enquiries and introductions.',
  },
  {
    label: 'GitHub',
    value: 'github.com/hamzalodhi2023',
    href: 'https://github.com/hamzalodhi2023',
    hint: 'Source code, issues and pull requests.',
  },
]

const TOPICS = [
  {
    title: 'Support',
    body: 'Check the FAQ first — it covers privacy, exports and account management. If the answer is not there, send the details by email.',
  },
  {
    title: 'Feedback',
    body: 'Ideas, bug reports and feature requests are all welcome. Tell me what would make KharchFlow clearer for you.',
  },
  {
    title: 'Security reports',
    body: 'Found a vulnerability? Email the steps to reproduce and the impact, and I will respond as quickly as possible.',
  },
]

export function ContactPage() {
  useSEO({
    title: 'Contact — KharchFlow Free Personal Finance Manager',
    description:
      'Contact KharchFlow for support, feedback or security reports. Reach the maintainer by email or through GitHub and LinkedIn.',
    canonical: 'https://kharchflow.vercel.app/contact',
    jsonLd: [websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd],
  })

  return (
    <div className="min-h-dvh bg-canvas">
      <Navbar />

      <main>
        <section className="border-b border-line bg-surface">
          <div className="mx-auto w-full max-w-3xl px-5 py-14 sm:py-16">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">Contact</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              Contact the developer
            </h1>
            <p className="mt-4 text-base leading-relaxed text-ink-muted">
              KharchFlow is designed and developed by Hamza Khan Lodhi. Questions, feedback and
              security reports come straight to me — there is no support desk in between.
            </p>

            <div className="mt-6 rounded-card border border-line bg-canvas/40 p-5">
              <p className="text-sm font-semibold text-ink">Hamza Khan Lodhi</p>
              <p className="mt-0.5 text-xs text-ink-muted">Developer &amp; owner of KharchFlow</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="details-heading" className="mx-auto w-full max-w-3xl px-5 py-14">
          <h2 id="details-heading" className="text-xl font-semibold text-ink">
            Contact details
          </h2>

          <dl className="mt-5 divide-y divide-line rounded-card border border-line bg-surface">
            {CONTACT_DETAILS.map((detail) => {
              const isEmail = detail.href.startsWith('mailto:')
              return (
                <div key={detail.label} className="flex flex-col gap-1 p-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                    {detail.label}
                  </dt>
                  <dd className="sm:text-right">
                    <a
                      href={detail.href}
                      {...(isEmail ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                      className="text-sm font-medium text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand"
                    >
                      {detail.value}
                    </a>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">{detail.hint}</p>
                  </dd>
                </div>
              )
            })}
          </dl>

          <div className="mt-10">
            <h2 className="text-xl font-semibold text-ink">What to write about</h2>
            <div className="mt-5 space-y-4">
              {TOPICS.map((topic) => (
                <div key={topic.title} className="rounded-card border border-line bg-surface p-5">
                  <h3 className="text-sm font-semibold text-ink">{topic.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{topic.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-2">
            <Link to="/faq" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              Read the FAQ
            </Link>
            <Link to="/security" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              Security details
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
