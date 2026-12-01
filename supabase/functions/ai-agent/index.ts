// =============================================================================
// ai-agent - Supabase Edge Function (Deno + TypeScript)
//
// Secure proxy to the Gemini API. The GEMINI_API_KEY never leaves the server.
// The client sends a conversation turn (contents + optional tool declarations
// + system instruction); this function forwards it to Gemini and returns the
// raw generateContent response. Tool execution happens on the client using
// the caller's own session and RLS-scoped services.
//
// Auth: Authorization: Bearer <access_token>
// Env:  GEMINI_API_KEY (required), GEMINI_MODEL (optional, default gemini-3.5-flash)
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import { corsHeaders } from '../_shared/cors.ts'

const DEFAULT_MODEL = 'gemini-3.5-flash'
const MAX_BODY_BYTES = 256 * 1024

interface ProxyRequest {
  contents: unknown
  tools?: unknown
  systemInstruction?: unknown
  generationConfig?: unknown
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed' })
  }

  const authorization = request.headers.get('Authorization')
  if (!authorization?.toLowerCase().startsWith('bearer ')) {
    return jsonResponse(401, { error: 'Missing bearer token' })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !anonKey) {
    console.error('ai-agent: SUPABASE_URL or SUPABASE_ANON_KEY is not configured')
    return jsonResponse(500, { error: 'Server is not configured' })
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) {
    return jsonResponse(401, { error: 'Invalid or expired session' })
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) {
    return jsonResponse(503, {
      error: 'AI agent is not configured. Set GEMINI_API_KEY in the Supabase Edge Function secrets.',
    })
  }

  const contentLength = Number(request.headers.get('content-length') ?? '0')
  if (contentLength > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: 'Request body too large' })
  }

  let body: ProxyRequest
  try {
    body = (await request.json()) as ProxyRequest
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON body' })
  }

  if (!body || !Array.isArray(body.contents)) {
    return jsonResponse(400, { error: 'contents must be an array' })
  }

  const model = (Deno.env.get('GEMINI_MODEL') ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL

  const geminiPayload: Record<string, unknown> = { contents: body.contents }
  if (body.tools !== undefined) geminiPayload.tools = body.tools
  if (body.systemInstruction !== undefined) geminiPayload.systemInstruction = body.systemInstruction
  if (body.generationConfig !== undefined) geminiPayload.generationConfig = body.generationConfig

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`

  let geminiResponse: Response
  try {
    geminiResponse = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiPayload),
    })
  } catch (err) {
    console.error('ai-agent: network error calling Gemini', err instanceof Error ? err.message : String(err))
    return jsonResponse(502, { error: 'Could not reach the AI service' })
  }

  const text = await geminiResponse.text()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    console.error('ai-agent: invalid JSON from Gemini')
    return jsonResponse(502, { error: 'Invalid response from AI service' })
  }

  if (!geminiResponse.ok) {
    const message =
      (parsed as { error?: { message?: string } })?.error?.message ?? `Gemini returned ${geminiResponse.status}`
    if (geminiResponse.status === 429) {
      return jsonResponse(429, { error: 'AI rate limit reached. Please wait and try again.', detail: message })
    }
    if (geminiResponse.status === 401 || geminiResponse.status === 403) {
      return jsonResponse(503, { error: 'AI service authentication failed. Check GEMINI_API_KEY.', detail: message })
    }
    return jsonResponse(geminiResponse.status, { error: message })
  }

  return new Response(JSON.stringify(parsed), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
})
