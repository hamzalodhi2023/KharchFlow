/**
 * JSON-LD structured data for KharchFlow.
 * Used on public pages (homepage, about) for search engine rich results.
 */

const SITE_URL = 'https://kharchflow.vercel.app'

export const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'KharchFlow',
  url: SITE_URL,
  description:
    'KharchFlow is a free personal finance manager for tracking accounts, transactions, budgets and spending analytics.',
}

export const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'KharchFlow',
  url: SITE_URL,
  logo: `${SITE_URL}/icons/icon-512.png`,
  founder: {
    '@type': 'Person',
    name: 'Hamza Khan Lodhi',
  },
  sameAs: [
    'https://github.com/hamzalodhi2023',
    'https://www.linkedin.com/in/hamzakhanlodhi/',
    'https://hamza-khan-lodhi.netlify.app',
  ],
}

export const softwareApplicationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'KharchFlow',
  applicationCategory: 'FinanceApplication',
  operatingSystem: 'Web',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  description:
    'Track accounts, transactions, budgets, savings goals and spending analytics with KharchFlow — a free personal finance manager.',
  url: SITE_URL,
}