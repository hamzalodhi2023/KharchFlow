import { JSDOM } from 'jsdom'

// Set up DOM environment before importing React
const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost',
})
globalThis.window = dom.window as any
globalThis.document = dom.window.document
try { globalThis.navigator = dom.window.navigator } catch { /* read-only in some runtimes */ }
globalThis.localStorage = dom.window.localStorage
globalThis.matchMedia = dom.window.matchMedia

// Now import React and render
import React from 'react'
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { ThemeProvider } from '../src/app/providers/theme-provider'
import { I18nProvider } from '../src/i18n/index'
import { LandingPage } from '../src/features/landing/landing-page'
import { AboutPage } from '../src/features/about/about-page'
import { FeaturesPage } from '../src/features/features/features-page'
import { HowItWorksPage } from '../src/features/how-it-works/how-it-works-page'
import { SecurityPage } from '../src/features/security/security-page'
import { FaqPage } from '../src/features/faq/faq-page'
import { ContactPage } from '../src/features/contact/contact-page'
import fs from 'node:fs'
import path from 'node:path'

const distDir = path.resolve(process.cwd(), 'dist')

function renderPage(url: string, Page: React.ComponentType) {
  return renderToString(
    React.createElement(StaticRouter, { location: url },
      React.createElement(ThemeProvider, null,
        React.createElement(I18nProvider, null,
          React.createElement(Page, null)
        )
      )
    )
  )
}

const template = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')

const routes = [
  {
    path: '/',
    Page: LandingPage,
    file: 'index.html',
    title: 'Free Expense Tracker &amp; Budget Planner | KharchFlow',
    description: 'KharchFlow is a free expense tracker and monthly budget planner for income and expense tracking, savings goals and offline use on any device.',
    canonical: 'https://kharchflow.vercel.app/',
  },
  {
    path: '/features',
    Page: FeaturesPage,
    file: 'features/index.html',
    title: 'Features — KharchFlow Free Personal Finance Manager',
    description: 'Accounts, budgets, analytics, recurring payments, categories and CSV exports: every KharchFlow feature, free and private by design.',
    canonical: 'https://kharchflow.vercel.app/features',
  },
  {
    path: '/how-it-works',
    Page: HowItWorksPage,
    file: 'how-it-works/index.html',
    title: 'How It Works — KharchFlow Free Personal Finance Manager',
    description: 'Add accounts, record transactions and let the database derive balances, budget progress and analytics. KharchFlow setup takes a minute.',
    canonical: 'https://kharchflow.vercel.app/how-it-works',
  },
  {
    path: '/security',
    Page: SecurityPage,
    file: 'security/index.html',
    title: 'Security and Privacy — KharchFlow Free Personal Finance Manager',
    description: 'KharchFlow security model: row-level security on every table, no bank connections, no secret keys in the browser and scoped CSV exports.',
    canonical: 'https://kharchflow.vercel.app/security',
  },
  {
    path: '/about',
    Page: AboutPage,
    file: 'about/index.html',
    title: 'About KharchFlow — Free Personal Finance Manager',
    description: 'Learn about KharchFlow: a free personal finance manager for tracking accounts, transactions, budgets, savings goals and spending analytics.',
    canonical: 'https://kharchflow.vercel.app/about',
  },
  {
    path: '/faq',
    Page: FaqPage,
    file: 'faq/index.html',
    title: 'FAQ — KharchFlow Free Personal Finance Manager',
    description: 'Answers about KharchFlow pricing, privacy, offline use, CSV exports, account deletion and password recovery.',
    canonical: 'https://kharchflow.vercel.app/faq',
  },
  {
    path: '/contact',
    Page: ContactPage,
    file: 'contact/index.html',
    title: 'Contact — KharchFlow Free Personal Finance Manager',
    description: 'Contact KharchFlow for support, feedback or security reports. Reach the maintainer by email or through GitHub and LinkedIn.',
    canonical: 'https://kharchflow.vercel.app/contact',
  },
]

for (const { path: routePath, Page, file, title, description, canonical } of routes) {
  const appHtml = renderPage(routePath, Page)

  let html = template.replace(
    '<div id="root" class="min-h-full"></div>',
    `<div id="root" class="min-h-full">${appHtml}</div>`,
  )

  // Update title
  html = html.replace(
    /<title>.*?<\/title>/,
    `<title>${title}</title>`,
  )

  // Update meta description
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${description}" />`,
  )

  // Update canonical URL
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${canonical}" />`,
  )

  // Update og:title
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${title}" />`,
  )

  // Update og:description
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${description}" />`,
  )

  // Update og:url
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${canonical}" />`,
  )

  // Update twitter:title
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${title}" />`,
  )

  // Update twitter:description
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${description}" />`,
  )

  const outputPath = path.join(distDir, file)
  const dir = path.dirname(outputPath)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(outputPath, html)
  console.log(`Prerendered: ${routePath} -> ${file}`)
}

console.log('Prerendering complete!')
