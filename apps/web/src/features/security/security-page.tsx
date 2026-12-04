import {
  FileSpreadsheet,
  KeyRound,
  LockKeyhole,
  Server,
  ShieldCheck,
  WifiOff,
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

const PILLARS = [
  {
    icon: Server,
    title: 'Row-level security on every table',
    body: 'Postgres policies scope every read and write to the signed-in user. The database enforces it, not the interface.',
  },
  {
    icon: LockKeyhole,
    title: 'No bank credentials, ever',
    body: 'KharchFlow never asks for a bank login and holds no funds. You add accounts with an opening balance.',
  },
  {
    icon: KeyRound,
    title: 'No secret keys in the browser',
    body: 'Only the public project URL and publishable key ship to the client. Service-role keys stay out of the bundle.',
  },
  {
    icon: WifiOff,
    title: 'Offline without leaking',
    body: 'Data cached on your device stays there. Changes sync when you reconnect through an authenticated session.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Exports only your records',
    body: 'CSV exports run through a secure Edge Function and contain nothing belonging to another account.',
  },
  {
    icon: ShieldCheck,
    title: 'Sessions that expire safely',
    body: 'Sessions refresh automatically and can be revoked. Optional App Lock adds a PIN or biometrics on your device.',
  },
]

export function SecurityPage() {
  useSEO({
    title: 'Security and Privacy — KharchFlow Free Personal Finance Manager',
    description:
      'KharchFlow security model: row-level security on every table, no bank connections, no secret keys in the browser and scoped CSV exports.',
    canonical: 'https://kharchflow.vercel.app/security',
    jsonLd: [websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd],
  })

  return (
    <div className="min-h-dvh bg-canvas">
      <Navbar />

      <main>
        <section className="bg-brand-950 text-white">
          <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:py-16">
            <div className="max-w-2xl">
              <span className="inline-flex rounded-xl bg-white/10 p-2">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
                Your records are private by construction
              </h1>
              <p className="mt-4 text-base leading-relaxed text-brand-100">
                KharchFlow does not hold your money and never asks for bank credentials. Every query
                is limited to the signed-in user at the database layer through row-level security.
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="pillars-heading" className="mx-auto w-full max-w-6xl px-5 py-14">
          <h2 id="pillars-heading" className="text-xl font-semibold text-ink">
            How the model holds together
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((pillar) => (
              <div key={pillar.title} className="rounded-card border border-line bg-surface p-5">
                <span className="inline-flex rounded-xl bg-brand-soft p-2 text-brand">
                  <pillar.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-ink">{pillar.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{pillar.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto w-full max-w-6xl px-5 py-14">
            <div className="max-w-2xl">
              <h2 className="text-xl font-semibold text-ink">Where your data lives</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Your records live in your own Supabase project. KharchFlow does not copy them to a
                separate server, and no third party receives them for advertising or analytics.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link to="/faq" className={buttonStyles({ variant: 'outline' })}>
                Read the FAQ
              </Link>
              <Link to="/sign-up" className={buttonStyles({})}>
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
