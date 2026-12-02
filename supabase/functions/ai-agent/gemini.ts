// =============================================================================
// Gemini request handling for the ai-agent Edge Function.
//
// This module deliberately avoids Deno globals so the retry/fallback logic can
// be unit-tested with Vitest. The API key is only ever used inside the request
// to Google; it is never returned to the client or logged.
//
// Policy:
// - Every individual Gemini request has a strict timeout (20-25s) and is
//   aborted when it expires; a hanging connection is never awaited forever.
// - The whole operation (retries + fallback) must fit inside an overall
//   deadline (55-60s), well below Supabase's 150s WORKER_RESOURCE_LIMIT.
// - 503 UNAVAILABLE is retried up to MAX_RETRIES times with exponential backoff.
// - 429, 400 and auth failures are surfaced immediately and are NEVER retried
//   and NEVER converted into a 503.
// - 404 / 503 on the primary model falls back to a second, currently available
//   free-tier Flash model. The fallback is configurable via GEMINI_FALLBACK_MODEL.
// - Running out of time returns status 504 (mapped to a friendly ai_timeout).
// =============================================================================

// gemini-3.5-flash is deprecated (Dec 1, 2026). gemini-3.8-flash is the
// current stable Flash model and gemini-3.6-flash is the previous stable one;
// both are available on the Gemini API free tier.
export const DEFAULT_MODEL = 'gemini-3.8-flash'
export const DEFAULT_FALLBACK_MODEL = 'gemini-3.6-flash'

export const MAX_RETRIES = 3
export const BASE_RETRY_DELAY_MS = 500
export const MAX_RETRY_DELAY_MS = 4_000

/**
 * Strict timeout for one Gemini HTTP request. A generateContent call that takes
 * longer than this is aborted instead of holding the worker open.
 */
export const DEFAULT_REQUEST_TIMEOUT_MS = 22_000

/**
 * Overall budget for one client request, covering every retry and fallback
 * attempt. Must stay well below the 150s Supabase wall-clock limit.
 */
export const DEFAULT_OVERALL_DEADLINE_MS = 55_000

/** Status used internally (and returned to the client) when time runs out. */
export const TIMEOUT_STATUS = 504

export interface GeminiRetryInfo {
  model: string
  attempt: number
  delayMs: number
  status: number
}

export interface GeminiCallOptions {
  apiKey: string
  payload: unknown
  primaryModel?: string | null
  fallbackModel?: string | null
  fetchImpl?: typeof fetch
  sleepImpl?: (ms: number) => Promise<void>
  nowImpl?: () => number
  /** Per-attempt timeout in ms (default DEFAULT_REQUEST_TIMEOUT_MS). */
  requestTimeoutMs?: number
  /** Overall budget in ms across all attempts (default DEFAULT_OVERALL_DEADLINE_MS). */
  overallDeadlineMs?: number
  onRetry?: (info: GeminiRetryInfo) => void
}

export interface GeminiCallResult {
  status: number
  body: unknown
  model: string
  attempts: number
  /** True when the overall deadline or a per-attempt timeout was hit. */
  timedOut?: boolean
}

interface SingleCall {
  status: number
  body: unknown
  headers?: Headers
  networkError?: boolean
  timedOut?: boolean
}

/** Resolve the ordered model list, de-duplicating an identical fallback. */
export function resolveModels(primary?: string | null, fallback?: string | null): string[] {
  const primaryModel = (primary ?? '').trim() || DEFAULT_MODEL
  const fallbackModel = (fallback ?? '').trim() || DEFAULT_FALLBACK_MODEL
  return primaryModel === fallbackModel ? [primaryModel] : [primaryModel, fallbackModel]
}

/** Exponential backoff (500ms, 1s, 2s, …) with jitter, capped at 4s. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const exponential = BASE_RETRY_DELAY_MS * 2 ** Math.max(0, attempt)
  const jitter = Math.floor(random() * (BASE_RETRY_DELAY_MS / 2))
  return Math.min(MAX_RETRY_DELAY_MS, exponential + jitter)
}

/** Extract Gemini's human-readable upstream error message, if present. */
export function extractGeminiMessage(body: unknown): string | undefined {
  const message = (body as { error?: { message?: unknown } } | null)?.error?.message
  return typeof message === 'string' && message.trim() ? message.trim().slice(0, 500) : undefined
}

function retryAfterMs(headers: Headers | undefined): number | undefined {
  if (!headers || typeof headers.get !== 'function') return undefined
  const raw = headers.get('retry-after')
  if (!raw) return undefined
  const seconds = Number(raw)
  if (!Number.isFinite(seconds) || seconds < 0) return undefined
  return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS)
}

function timeoutBody(message: string): unknown {
  return { error: { message } }
}

/**
 * One Gemini HTTP request, raced against a strict timeout.
 *
 * The fetch is aborted on timeout and the race resolves immediately, so a fetch
 * implementation that never settles cannot keep the worker alive.
 */
async function callModel(
  fetchImpl: typeof fetch,
  model: string,
  apiKey: string,
  payload: unknown,
  timeoutMs: number,
): Promise<SingleCall> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const message = `Gemini request timed out after ${timeoutMs}ms`
  const controller = new AbortController()

  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<SingleCall>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve({ status: TIMEOUT_STATUS, body: timeoutBody(message), timedOut: true })
    }, Math.max(1, timeoutMs))
  })

  const work = (async (): Promise<SingleCall> => {
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })

      const text = await response.text()
      let body: unknown = null
      if (text.trim()) {
        try {
          body = JSON.parse(text)
        } catch {
          return {
            status: 502,
            body: { error: { message: 'Invalid JSON from AI service' } },
            headers: response.headers,
          }
        }
      }

      if (response.ok) return { status: 200, body, headers: response.headers }
      return { status: response.status, body, headers: response.headers }
    } catch (err) {
      // Aborts caused by our own timer are timeouts, not transient network faults.
      if (controller.signal.aborted) {
        return { status: TIMEOUT_STATUS, body: timeoutBody(message), timedOut: true }
      }
      return {
        status: 0,
        body: { error: { message: err instanceof Error ? err.message : String(err) } },
        networkError: true,
      }
    }
  })()

  try {
    return await Promise.race([work, timeout])
  } finally {
    if (timer) clearTimeout(timer)
    // The losing fetch promise may still reject later; never surface it as an
    // unhandled rejection.
    void work.catch(() => undefined)
  }
}

/**
 * Call Gemini with retry-on-503 and fallback to a secondary model, all inside a
 * single overall deadline.
 *
 * The returned status is 200 on success, 504 when the deadline/timeout was hit,
 * otherwise the last meaningful status: 429/400/401/403 are returned unchanged
 * (never retried, never fallback), while exhausted 503s and 404s become 503 once
 * every model has been tried.
 */
export async function generateContent(options: GeminiCallOptions): Promise<GeminiCallResult> {
  const fetchImpl = options.fetchImpl ?? fetch
  const sleep = options.sleepImpl ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const now = options.nowImpl ?? (() => Date.now())
  const requestTimeoutMs = Math.max(1, options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS)
  const overallDeadlineMs = Math.max(1, options.overallDeadlineMs ?? DEFAULT_OVERALL_DEADLINE_MS)
  const models = resolveModels(options.primaryModel, options.fallbackModel)
  const deadline = now() + overallDeadlineMs

  const timedOutResult = (model: string, attempts: number): GeminiCallResult => ({
    status: TIMEOUT_STATUS,
    body: timeoutBody(`AI request exceeded the ${overallDeadlineMs}ms deadline`),
    model,
    attempts,
    timedOut: true,
  })

  let last: GeminiCallResult = {
    status: 502,
    body: { error: { message: 'No AI model available' } },
    model: models[0] ?? DEFAULT_MODEL,
    attempts: 0,
  }

  for (const model of models) {
    let attempts = 0
    let fallbackToNextModel = false

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const remaining = deadline - now()
      if (remaining <= 0) return timedOutResult(model, attempts)

      attempts++
      const call = await callModel(fetchImpl, model, options.apiKey, options.payload, Math.min(requestTimeoutMs, remaining))

      if (call.status === 200) {
        return { status: 200, body: call.body, model, attempts }
      }

      // A single request that timed out means there is no usable answer left in
      // the budget; abort instead of waiting for more attempts.
      if (call.timedOut || call.status === TIMEOUT_STATUS) {
        return timedOutResult(model, attempts)
      }

      if (call.status === 502) {
        // A 2xx with an unparseable body is not transient.
        return { status: 502, body: call.body, model, attempts }
      }

      if (call.networkError) {
        if (attempt < MAX_RETRIES) {
          const delayMs = backoffDelay(attempt)
          if (now() + delayMs >= deadline) return timedOutResult(model, attempts)
          options.onRetry?.({ model, attempt: attempt + 1, delayMs, status: 0 })
          await sleep(delayMs)
          continue
        }
        // A network failure is not model-specific, so there is nothing to gain
        // from trying another model.
        return {
          status: 502,
          body: { error: { message: 'Could not reach the AI service' } },
          model,
          attempts,
        }
      }

      if (call.status === 503 && attempt < MAX_RETRIES) {
        const delayMs = retryAfterMs(call.headers) ?? backoffDelay(attempt)
        // Never sleep past the deadline: report a timeout instead of letting
        // Supabase kill the worker.
        if (now() + delayMs >= deadline) return timedOutResult(model, attempts)
        options.onRetry?.({ model, attempt: attempt + 1, delayMs, status: call.status })
        await sleep(delayMs)
        continue
      }

      last = { status: call.status, body: call.body, model, attempts }
      // A model that is unavailable (503) or gone (404) can be replaced by the
      // fallback model. Everything else (429, 400, auth, …) is final.
      fallbackToNextModel = call.status === 503 || call.status === 404
      break
    }

    if (!fallbackToNextModel) return last

    // Only try the fallback when some budget is left for at least one call.
    if (deadline - now() <= 0) return timedOutResult(model, attempts)
  }

  return last
}
