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

const CHANNELS = [
  {
    title: 'Support',
    body: 'Check the FAQ first — it covers privacy, exports and account management. If the answer is not there, email support@kharchflow.dev.',
  },
  {
    title: 'Feedback',
    body: 'Ideas, bug reports and feature requests are all welcome. Tell us what would make KharchFlow clearer for you.',
  },
  {
    title: 'Security reports',
    body: 'Found a vulnerability? Email support@kharchflow.dev with the details and steps to reproduce, and we will respond as quickly as possible.',
  },
]

const SOCIALS = [
  { href: 'https://github.com/hamzalodhi2023', label: 'GitHub' },
  { href: 'https://www.linkedin.com/in/hamzakhanlodhi/', label: 'LinkedIn' },
  { href: 'https://hamza-khan-lodhi.netlify.app', label: 'Portfolio' },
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
              Talk to the maintainer
            </h1>
            <p className="mt-4 text-base leading-relaxed text-ink-muted">
              KharchFlow is built and maintained by Hamza Khan Lodhi. Questions, feedback and security
              reports all reach the same inbox.
            </p>
          </div>
        </section>

        <section aria-labelledby="channels-heading" className="mx-auto w-full max-w-3xl px-5 py-14">
          <h2 id="channels-heading" className="sr-only">
            Contact options
          </h2>

          <div className="space-y-4">
            {CHANNELS.map((channel) => (
              <div key={channel.title} className="rounded-card border border-line bg-surface p-5">
                <h3 className="text-sm font-semibold text-ink">{channel.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{channel.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-card border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold text-ink">Email</h3>
            <a
              href="mailto:support@kharchflow.dev"
              className="mt-1.5 inline-block text-sm font-medium text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand"
            >
              support@kharchflow.dev
            </a>
            <p className="mt-2 text-xs text-ink-subtle">
              Replies usually arrive within two working days.
            </p>
          </div>

          <div className="mt-6 rounded-card border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold text-ink">Elsewhere</h3>
            <ul className="mt-2 flex flex-wrap gap-4 text-sm text-ink-muted">
              {SOCIALS.map((social) => (
                <li key={social.href}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-ink"
                  >
                    {social.label}
                  </a>
                </li>
              ))}
            </ul>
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
