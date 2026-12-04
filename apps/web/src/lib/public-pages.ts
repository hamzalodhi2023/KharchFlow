/**
 * Single source of truth for the SEO metadata of every public page.
 *
 * Both the React pages (`useSEO`) and the prerender script read from here, so
 * the title, description, canonical URL and structured data in the generated
 * HTML can never drift from what the app sets at runtime.
 */
import type { SeoOptions } from './seo'
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  siteEntities,
  SITE_URL,
  webPageJsonLd,
} from './structured-data'
import { FAQS } from '@/features/faq/faq-data'

function page({
  path,
  title,
  description,
  crumbs,
  extra = [],
}: {
  path: string
  title: string
  description: string
  crumbs: { name: string; path: string }[]
  extra?: Record<string, unknown>[]
}): SeoOptions {
  return {
    title,
    description,
    canonical: path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`,
    ogType: 'website',
    jsonLd: [
      ...siteEntities,
      webPageJsonLd({ path, name: title, description }),
      breadcrumbJsonLd(crumbs),
      ...extra,
    ],
  }
}

export const PUBLIC_PAGE_SEO = {
  '/': page({
    path: '/',
    title: 'KharchFlow — Free Expense Tracker & Personal Finance Manager',
    description:
      'Manage your money with KharchFlow, a free personal finance manager. Track expenses, accounts, budgets, savings goals and spending analytics in one place.',
    crumbs: [{ name: 'Home', path: '/' }],
  }),
  '/features': page({
    path: '/features',
    title: 'Features — KharchFlow Expense Tracker & Budget Planner',
    description:
      'Explore KharchFlow features: multiple accounts, category budgets, spending analytics, recurring payments, bills, savings goals and CSV exports. Free to use.',
    crumbs: [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
    ],
  }),
  '/how-it-works': page({
    path: '/how-it-works',
    title: 'How It Works — KharchFlow Personal Finance Manager',
    description:
      'See how KharchFlow works: add accounts with opening balances, record income, expenses and transfers, then let the database derive balances and budget progress.',
    crumbs: [
      { name: 'Home', path: '/' },
      { name: 'How It Works', path: '/how-it-works' },
    ],
  }),
  '/security': page({
    path: '/security',
    title: 'Security and Privacy — KharchFlow',
    description:
      'KharchFlow keeps money data private: row-level security on every table, no bank connections, no secret keys in the browser and CSV exports limited to your records.',
    crumbs: [
      { name: 'Home', path: '/' },
      { name: 'Security', path: '/security' },
    ],
  }),
  '/about': page({
    path: '/about',
    title: 'About KharchFlow — Free Personal Finance Manager',
    description:
      'KharchFlow is a free personal finance manager built by Hamza Khan Lodhi. See how accounts, budgets, bills, savings goals and analytics fit into one clear picture.',
    crumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
    ],
  }),
  '/faq': page({
    path: '/faq',
    title: 'FAQ — KharchFlow Expense Tracker',
    description:
      'Answers to common KharchFlow questions: is it free, does it connect to your bank, how data privacy works, offline use, CSV exports and account deletion.',
    crumbs: [
      { name: 'Home', path: '/' },
      { name: 'FAQ', path: '/faq' },
    ],
    extra: [faqPageJsonLd(FAQS)],
  }),
  '/contact': page({
    path: '/contact',
    title: 'Contact — KharchFlow Developer and Owner',
    description:
      'Contact Hamza Khan Lodhi, the developer and owner of KharchFlow, by email, LinkedIn or GitHub for support, feedback and security reports.',
    crumbs: [
      { name: 'Home', path: '/' },
      { name: 'Contact', path: '/contact' },
    ],
  }),
} satisfies Record<string, SeoOptions>

/** Look up a page's metadata by path, for the prerender script. */
export function publicPageSeo(path: string): SeoOptions {
  const seo = (PUBLIC_PAGE_SEO as Record<string, SeoOptions | undefined>)[path]
  if (!seo) throw new Error(`Missing SEO metadata for ${path}`)
  return seo
}

/** Every public page that is prerendered, indexed and listed in the sitemap. */
export const PUBLIC_ROUTES = Object.keys(PUBLIC_PAGE_SEO)
