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
import { publicPageSeo } from '../src/lib/public-pages'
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

/** Escape text for use inside an HTML tag or attribute. */
function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const template = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')

const routes = [
  { path: '/', Page: LandingPage, file: 'index.html' },
  { path: '/features', Page: FeaturesPage, file: 'features/index.html' },
  { path: '/how-it-works', Page: HowItWorksPage, file: 'how-it-works/index.html' },
  { path: '/security', Page: SecurityPage, file: 'security/index.html' },
  { path: '/about', Page: AboutPage, file: 'about/index.html' },
  { path: '/faq', Page: FaqPage, file: 'faq/index.html' },
  { path: '/contact', Page: ContactPage, file: 'contact/index.html' },
]

for (const { path: routePath, Page, file } of routes) {
  const seo = publicPageSeo(routePath)

  const title = esc(seo.title)
  const description = esc(seo.description)
  const canonical = esc(seo.canonical ?? '')
  const ogType = esc(seo.ogType ?? 'website')
  const appHtml = renderPage(routePath, Page)

  let html = template.replace(
    '<div id="root" class="min-h-full"></div>',
    `<div id="root" class="min-h-full">${appHtml}</div>`,
  )

  // Drop any JSON-LD that came from the shell so each page emits exactly one set.
  html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')

  html = html.replace(/<title>.*?<\/title>/, `<title>${title}</title>`)

  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${description}" />`,
  )

  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${canonical}" />`,
  )

  html = html.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:type" content="${ogType}" />`,
  )

  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${title}" />`,
  )

  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${description}" />`,
  )

  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${canonical}" />`,
  )

  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${title}" />`,
  )

  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${description}" />`,
  )

  // Page-specific structured data, in the HTML rather than after hydration.
  const jsonLd = seo.jsonLd ? (Array.isArray(seo.jsonLd) ? seo.jsonLd : [seo.jsonLd]) : []
  const blocks = jsonLd
    .map((item) => `    <script type="application/ld+json">${JSON.stringify(item)}</script>`)
    .join('\n')
  if (blocks) {
    html = html.replace('</head>', `${blocks}\n  </head>`)
  }

  const outputPath = path.join(distDir, file)
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, html)
  console.log(`Prerendered: ${routePath} -> ${file} (${jsonLd.length} JSON-LD blocks)`)
}

console.log('Prerendering complete!')
