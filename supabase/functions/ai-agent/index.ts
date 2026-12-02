// =============================================================================
// ai-agent - Supabase Edge Function (Deno + TypeScript)
//
// Secure proxy to the Gemini API. The GEMINI_API_KEY never leaves the server.
// The client sends a conversation turn (contents + optional tool declarations
// + system instruction); this function forwards it to Gemini and returns the
// raw generateContent response. Tool execution happens on the client using
// the caller's own session and RLS-scoped services.
//
// Reliability:
// - 503 UNAVAILABLE is retried up to 3 times with exponential backoff.
// - If the primary model stays unavailable, a fallback free-tier Flash model
//   is tried (GEMINI_FALLBACK_MODEL, default gemini-3.6-flash).
// - 429, 400 and authentication failures are surfaced as their own errors and
//   are never retried or reported as 503.
// - Each Gemini call times out after ~22s and every retry/fallback attempt must
//   finish inside a ~55s overall deadline. Exhausting it returns 504
//   (code ai_timeout) so the worker is never killed at Supabase's 150s limit.
//
// Auth: Authorization: Bearer <access_token>
// Env:  GEMINI_API_KEY (required)
//       GEMINI_MODEL (optional, default gemini-3.8-flash)
//       GEMINI_FALLBACK_MODEL (optional, default gemini-3.6-flash)
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import { corsHeaders } from '../_shared/cors.ts'
import {
  DEFAULT_FALLBACK_MODEL,
  DEFAULT_MODEL,
  DEFAULT_OVERALL_DEADLINE_MS,
  DEFAULT_REQUEST_TIMEOUT_MS,
  extractGeminiMessage,
  generateContent,
  MAX_RETRIES,
  resolveModels,
} from './gemini.ts'

const MAX_BODY_BYTES = 256 * 1024

const FRIENDLY_UNAVAILABLE = 'The AI assistant is temporarily unavailable. Please try again in a moment.'
const FRIENDLY_TIMEOUT = 'The AI assistant took too long to respond. Please try again.'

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
    // A missing key is a configuration problem, not a service outage.
    console.error('ai-agent: GEMINI_API_KEY is not configured')
    return jsonResponse(500, {
      error: 'AI agent is not configured. Set GEMINI_API_KEY in the Supabase Edge Function secrets.',
      code: 'ai_auth_error',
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

  const primaryModel = (Deno.env.get('GEMINI_MODEL') ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL
  const fallbackModel = (Deno.env.get('GEMINI_FALLBACK_MODEL') ?? DEFAULT_FALLBACK_MODEL).trim() || DEFAULT_FALLBACK_MODEL
  const models = resolveModels(primaryModel, fallbackModel)

  const geminiPayload: Record<string, unknown> = { contents: body.contents }
  if (body.tools !== undefined) geminiPayload.tools = body.tools
  if (body.systemInstruction !== undefined) geminiPayload.systemInstruction = body.systemInstruction
  if (body.generationConfig !== undefined) geminiPayload.generationConfig = body.generationConfig

  const result = await generateContent({
    apiKey,
    payload: geminiPayload,
    primaryModel,
    fallbackModel,
    requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    overallDeadlineMs: DEFAULT_OVERALL_DEADLINE_MS,
    onRetry: (info) => {
      console.warn(
        `ai-agent: ${info.model} returned ${info.status}; retry ${info.attempt}/${MAX_RETRIES} in ${info.delayMs}ms`,
      )
    },
  })

  if (result.status === 200) {
    if (models.length > 1 && result.model !== models[0]) {
      console.warn(`ai-agent: primary model unavailable, served by fallback model ${result.model}`)
    }
    return new Response(JSON.stringify(result.body), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  const detail = extractGeminiMessage(result.body)

  if (result.status === 504) {
    console.error(
      `ai-agent: deadline exceeded after ${result.attempts} attempt(s) on ${result.model}: ${detail ?? 'timeout'}`,
    )
    return jsonResponse(504, { error: FRIENDLY_TIMEOUT, code: 'ai_timeout' })
  }

  if (result.status === 429) {
    return jsonResponse(429, {
      error: 'AI rate limit reached. Please wait and try again.',
      code: 'ai_rate_limited',
      detail,
    })
  }
  if (result.status === 400) {
    return jsonResponse(400, {
      error: 'The AI request was invalid. Please rephrase and try again.',
      code: 'ai_bad_request',
      detail,
    })
  }
  if (result.status === 401 || result.status === 403) {
    // Never map an authentication/configuration failure to 503: retrying or
    // falling back cannot fix a bad API key.
    console.error('ai-agent: Gemini authentication failed. Check GEMINI_API_KEY.')
    return jsonResponse(500, {
      error: 'The AI assistant is not configured correctly. Please contact support.',
      code: 'ai_auth_error',
    })
  }
  if (result.status === 404 || result.status === 503) {
    console.error(
      `ai-agent: no model available after ${result.attempts} attempt(s); last model ${result.model} (status ${result.status})`,
    )
    return jsonResponse(503, { error: FRIENDLY_UNAVAILABLE, code: 'ai_unavailable' })
  }
  if (result.status === 502) {
    return jsonResponse(502, {
      error: 'Could not reach the AI service. Please try again.',
      code: 'ai_network_error',
    })
  }

  console.error(`ai-agent: unexpected Gemini status ${result.status} from ${result.model}`)
  return jsonResponse(502, {
    error: 'The AI service returned an unexpected error. Please try again.',
    code: 'ai_upstream_error',
  })
})
