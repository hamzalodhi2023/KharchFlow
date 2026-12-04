/**
 * SEO metadata management for KharchFlow.
 *
 * Since this is a React SPA without server-side rendering, we manage
 * document-level meta tags via this utility. Each public page calls
 * `useSEO` to set its title, description, canonical URL, and other
 * metadata. Private routes use `useNoIndex` to prevent search indexing.
 */

const SITE_URL = 'https://kharchflow.vercel.app'

export interface SeoOptions {
  title: string
  description: string
  canonical?: string
  ogType?: string
  noindex?: boolean
  jsonLd?: Record<string, unknown> | Record<string, unknown>[]
}

function setMeta(name: string, content: string, property = false) {
  const attr = property ? 'property' : 'name'
  let el = document.querySelector(`meta[${attr}="${name}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, name)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setLink(rel: string, href: string) {
  let el = document.querySelector(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

/**
 * Removes every JSON-LD block in the head, including the ones baked into the
 * prerendered HTML. Hydration then installs the identical page graph instead of
 * leaving crawlers with two copies of each entity to reconcile.
 */
function removeJsonLd() {
  document.querySelectorAll('script[type="application/ld+json"]').forEach((el) => el.remove())
}

function addJsonLd(data: Record<string, unknown> | Record<string, unknown>[]) {
  removeJsonLd()
  const items = Array.isArray(data) ? data : [data]
  for (const item of items) {
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.setAttribute('data-seo', 'true')
    script.textContent = JSON.stringify(item)
    document.head.appendChild(script)
  }
}

export function applySeo(options: SeoOptions) {
  // Skip DOM manipulation during SSR
  if (typeof document === 'undefined') return

  const { title, description, canonical, ogType = 'website', noindex = false, jsonLd } = options

  // Title
  document.title = title

  // Basic meta
  setMeta('description', description)
  setMeta('robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large')

  // Canonical
  const canonicalUrl = canonical || `${SITE_URL}${window.location.pathname}`
  setLink('canonical', canonicalUrl)

  // Open Graph
  setMeta('og:title', title, true)
  setMeta('og:description', description, true)
  setMeta('og:url', canonicalUrl, true)
  setMeta('og:type', ogType, true)
  setMeta('og:site_name', 'KharchFlow', true)
  setMeta('og:image', `${SITE_URL}/icons/icon-512.png`, true)

  // Twitter
  setMeta('twitter:card', 'summary_large_image')
  setMeta('twitter:title', title)
  setMeta('twitter:description', description)
  setMeta('twitter:image', `${SITE_URL}/icons/icon-512.png`)

  // JSON-LD
  if (jsonLd) {
    addJsonLd(jsonLd)
  } else {
    removeJsonLd()
  }
}

export function useNoIndex() {
  applySeo({
    title: 'KharchFlow',
    description: 'KharchFlow personal finance manager.',
    noindex: true,
  })
}

export { SITE_URL }