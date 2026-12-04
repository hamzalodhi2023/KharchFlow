/**
 * JSON-LD structured data for KharchFlow.
 *
 * Entities are linked by `@id` so a page can reference the site, organisation
 * and application without repeating or contradicting them. Every claim here is
 * factual: KharchFlow is a free, browser-based personal finance manager and the
 * only person behind it is its founder.
 */

export const SITE_URL = 'https://kharchflow.vercel.app'
export const SITE_NAME = 'KharchFlow'
export const SITE_DESCRIPTION =
  'KharchFlow is a free personal finance manager for tracking accounts, transactions, budgets and spending analytics.'

export const PORTFOLIO_URL = 'https://hamza-khan-lodhi.vercel.app/'
export const GITHUB_URL = 'https://github.com/hamzalodhi2023'
export const LINKEDIN_URL = 'https://www.linkedin.com/in/hamzakhanlodhi/'

const WEBSITE_ID = `${SITE_URL}/#website`
const ORGANIZATION_ID = `${SITE_URL}/#organization`
const SOFTWARE_ID = `${SITE_URL}/#software`

export const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: SITE_NAME,
  alternateName: ['Kharch Flow', 'KharchFlow expense tracker'],
  url: `${SITE_URL}/`,
  description: SITE_DESCRIPTION,
  inLanguage: 'en',
  publisher: { '@id': ORGANIZATION_ID },
}

export const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  logo: {
    '@type': 'ImageObject',
    url: `${SITE_URL}/icons/icon-512.png`,
    width: 512,
    height: 512,
  },
  founder: {
    '@type': 'Person',
    name: 'Hamza Khan Lodhi',
    url: LINKEDIN_URL,
  },
  sameAs: [GITHUB_URL, LINKEDIN_URL, PORTFOLIO_URL],
}

export const softwareApplicationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  '@id': SOFTWARE_ID,
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  applicationCategory: 'FinanceApplication',
  applicationSubCategory: 'Personal Finance',
  operatingSystem: 'Web',
  description:
    'Track accounts, transactions, budgets, savings goals and spending analytics with KharchFlow — a free personal finance manager.',
  isAccessibleForFree: true,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  featureList: [
    'Multiple accounts with derived balances',
    'Income, expense and transfer tracking',
    'Category and monthly budgets',
    'Recurring transactions and bills',
    'Savings goals',
    'Spending analytics',
    'CSV export',
    'Offline use as an installable web app',
  ],
  publisher: { '@id': ORGANIZATION_ID },
}

/** The three site-wide entities, repeated on every public page. */
export const siteEntities = [websiteJsonLd, organizationJsonLd, softwareApplicationJsonLd]

function absoluteUrl(path: string): string {
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`
}

export function webPageJsonLd({
  path,
  name,
  description,
}: {
  path: string
  name: string
  description: string
}) {
  const url = absoluteUrl(path)
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name,
    description,
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': SOFTWARE_ID },
    inLanguage: 'en',
    publisher: { '@id': ORGANIZATION_ID },
  }
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  }
}

export function faqPageJsonLd(faqs: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  }
}
