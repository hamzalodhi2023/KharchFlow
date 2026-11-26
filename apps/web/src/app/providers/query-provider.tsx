import { useState } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@/lib/query-client'

export function QueryProvider({ children }: { children: React.ReactNode }) {
  // One client per app instance; created at module level so the router loaders
  // and providers share it.
  const [client] = useState(() => queryClient)
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
