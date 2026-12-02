import { useEffect } from 'react'
import { applySeo, useNoIndex as applyNoIndex, type SeoOptions } from '@/lib/seo'

/**
 * Hook to set page-level SEO metadata.
 *
 * Usage:
 *   useSEO({
 *     title: 'KharchFlow — Free Expense Tracker',
 *     description: 'Track accounts, transactions, budgets and spending analytics.',
 *   })
 */
export function useSEO(options: SeoOptions) {
  useEffect(() => {
    applySeo(options)
  }, [options.title, options.description, options.canonical, options.ogType, options.noindex, options.jsonLd])
}

export { applyNoIndex as useNoIndex }