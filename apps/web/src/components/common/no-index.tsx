import { type ReactNode } from 'react'
import { useNoIndex } from '@/hooks/use-seo'

/**
 * Wraps a page to set noindex robots meta tag.
 * Used for private/authenticated routes that should not be indexed.
 */
export function NoIndex({ children }: { children: ReactNode }) {
  useNoIndex()
  return <>{children}</>
}