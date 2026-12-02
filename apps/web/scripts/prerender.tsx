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

const pageMeta = {
  '/': {
    title: 'KharchFlow — Free Personal Finance Manager &amp; Expense Tracker',
    description: 'KharchFlow is a free personal finance manager for tracking accounts, transactions, budgets, savings goals and spending analytics. Take control of your money.',
    canonical: 'https://kharchflow.vercel.app/',
  },
  '/about': {
    title: 'About KharchFlow — Free Personal Finance Manager',
    description: 'Learn about KharchFlow: a free personal finance manager for tracking accounts, transactions, budgets, savings goals and spending analytics.',
    canonical: 'https://kharchflow.vercel.app/about',
  },
}

const routes = [
  { path: '/', Page: LandingPage, file: 'index.html' },
  { path: '/about', Page: AboutPage, file: 'about/index.html' },
]

for (const { path: routePath, Page, file } of routes) {
  const appHtml = renderPage(routePath, Page)
  const meta = pageMeta[routePath as keyof typeof pageMeta]

  let html = template.replace(
    '<div id="root" class="min-h-full"></div>',
    `<div id="root" class="min-h-full">${appHtml}</div>`,
  )

  // Update title
  html = html.replace(
    /<title>.*?<\/title>/,
    `<title>${meta.title}</title>`,
  )

  // Update meta description
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${meta.description}" />`,
  )

  // Update canonical URL
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${meta.canonical}" />`,
  )

  // Update og:title
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${meta.title}" />`,
  )

  // Update og:description
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${meta.description}" />`,
  )

  // Update og:url
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${meta.canonical}" />`,
  )

  // Update twitter:title
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${meta.title}" />`,
  )

  // Update twitter:description
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${meta.description}" />`,
  )

  const outputPath = path.join(distDir, file)
  const dir = path.dirname(outputPath)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(outputPath, html)
  console.log(`Prerendered: ${routePath} -> ${file}`)
}

console.log('Prerendering complete!')