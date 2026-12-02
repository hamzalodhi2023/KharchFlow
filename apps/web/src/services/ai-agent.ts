import { supabase } from '@/lib/supabase'

export interface GeminiContentPart {
  text?: string
  functionCall?: { name: string; args?: Record<string, unknown> }
  functionResponse?: { name: string; response: unknown }
  inlineData?: { mimeType: string; data: string }
}

export interface GeminiContent {
  role: 'user' | 'model'
  parts: GeminiContentPart[]
}

export interface GeminiTool {
  functionDeclarations: Array<{
    name: string
    description: string
    parameters: Record<string, unknown>
  }>
}

export interface GeminiGenerateRequest {
  contents: GeminiContent[]
  tools?: GeminiTool[]
  systemInstruction?: { parts: { text: string }[] }
  generationConfig?: Record<string, unknown>
}

export interface GeminiCandidate {
  content?: { role?: string; parts?: GeminiContentPart[] }
  finishReason?: string
}

export interface GeminiResponse {
  candidates?: GeminiCandidate[]
  promptFeedback?: { blockReason?: string }
  error?: string
}

const MESSAGE_UNAVAILABLE = 'The AI assistant is temporarily unavailable. Please try again in a moment.'
const MESSAGE_RATE_LIMITED = 'The AI assistant is getting too many requests right now. Please wait a few seconds and try again.'
const MESSAGE_BAD_REQUEST = 'The AI assistant could not process that request. Please rephrase and try again.'
const MESSAGE_AUTH = 'The AI assistant is not available right now. Please try again later.'
const MESSAGE_NETWORK = 'Could not reach the AI assistant. Check your connection and try again.'
const MESSAGE_TIMEOUT = 'The AI assistant took too long to respond. Please try again.'
const MESSAGE_GENERIC = 'The AI assistant ran into a problem. Please try again.'

/**
 * Client-side safety net: the Edge Function answers with a 504 inside ~55s, but
 * if the transport itself stalls we abort instead of waiting forever.
 */
export const AI_REQUEST_TIMEOUT_MS = 60_000

/**
 * Turn any upstream/transport error text into a short, friendly message the
 * user can act on. Keeps unavailability, rate limiting, bad requests, auth and
 * connectivity problems distinct so a 503 is never mistaken for a quota error.
 */
export function friendlyAiErrorMessage(raw: string): string {
  const message = (raw ?? '').trim()
  const lower = message.toLowerCase()

  if (lower.includes('timed out') || lower.includes('timeout') || lower.includes('took too long') || lower.includes('504')) {
    return MESSAGE_TIMEOUT
  }
  if (lower.includes('temporarily unavailable') || lower.includes('unavailable') || lower.includes('overloaded') || lower.includes('503')) {
    return MESSAGE_UNAVAILABLE
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('429') || lower.includes('quota')) {
    return MESSAGE_RATE_LIMITED
  }
  if (lower.includes('invalid or expired session') || lower.includes('session expired') || lower.includes('jwt')) {
    return 'Your session has expired. Please sign in again.'
  }
  if (lower.includes('not configured') || lower.includes('authentication failed') || lower.includes('api key')) {
    return MESSAGE_AUTH
  }
  if (
    lower.includes('failed to send a request') ||
    lower.includes('could not reach') ||
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('connection')
  ) {
    return MESSAGE_NETWORK
  }
  if (lower.includes('invalid') || lower.includes('could not process') || lower.includes('400')) {
    return MESSAGE_BAD_REQUEST
  }
  if (/please try again|please wait|please sign in/i.test(message)) return message
  return MESSAGE_GENERIC
}

/**
 * Call the AI agent edge function. Returns the raw Gemini generateContent
 * response. Throws a friendly Error on network/auth/quota/unavailability
 * errors so callers can react.
 */
export async function callAiAgent(request: GeminiGenerateRequest): Promise<GeminiResponse> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('AI request timed out'))
    }, AI_REQUEST_TIMEOUT_MS)
  })

  let data: GeminiResponse | null
  let error: unknown
  try {
    const response = await Promise.race([
      supabase.functions.invoke<GeminiResponse>('ai-agent', {
        body: request,
        signal: controller.signal,
      }),
      timedOut,
    ])
    data = response.data
    error = response.error
  } catch (err) {
    throw new Error(friendlyAiErrorMessage(err instanceof Error ? err.message : String(err)))
  } finally {
    if (timer) clearTimeout(timer)
  }

  if (error) {
    // supabase-js wraps non-2xx as FunctionsHttpError with a context response.
    // Surface the real status/body (e.g. model-not-available) instead of the
    // generic wrapper message.
    let message = (error as { message?: string }).message ?? 'AI request failed'
    const context = (error as { context?: { text?: () => Promise<string>; status?: number } }).context
    if (context && typeof context.text === 'function') {
      try {
        const parsed = JSON.parse(await context.text()) as { error?: string; message?: string }
        if (parsed?.error) message = parsed.error
        else if (parsed?.message) message = parsed.message
      } catch {
        // fall back to wrapper message
      }
    }
    throw new Error(friendlyAiErrorMessage(message))
  }
  if (!data) throw new Error(MESSAGE_GENERIC)
  if (data.error) throw new Error(friendlyAiErrorMessage(data.error))
  return data
}
