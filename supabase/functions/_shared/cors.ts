// Shared CORS headers for KharchFlow Edge Functions.
// Requests are authenticated with a bearer token (no cookies), so a wildcard
// origin does not expose user data: RLS still scopes every row to the caller.

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Content-Disposition',
}

export function handlePreflight(request: Request): Response | null {
  if (request.method !== 'OPTIONS') return null
  return new Response('ok', { headers: corsHeaders })
}
