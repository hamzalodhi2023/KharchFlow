import { describe, it, expect, vi, beforeEach } from 'vitest'

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }))

vi.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke } },
}))

import { callAiAgent, friendlyAiErrorMessage } from './ai-agent'

function contextResponse(status: number, body: Record<string, unknown>) {
  return {
    status,
    text: async () => JSON.stringify(body),
  }
}

describe('callAiAgent error handling', () => {
  beforeEach(() => {
    invoke.mockReset()
  })

  it('returns the Gemini response on success', async () => {
    invoke.mockResolvedValue({ data: { candidates: [{ content: { parts: [{ text: 'Hello' }] } }] }, error: null })
    const result = await callAiAgent({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })
    expect(result.candidates?.[0]?.content?.parts?.[0]?.text).toBe('Hello')
  })

  it('shows a friendly message for a 503 UNAVAILABLE', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: contextResponse(503, { error: 'The AI service is temporarily unavailable.', code: 'ai_unavailable' }),
      },
    })
    await expect(callAiAgent({ contents: [] })).rejects.toThrow(
      'The AI assistant is temporarily unavailable. Please try again in a moment.',
    )
  })

  it('shows a rate-limit message for 429 and never a 503 message', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: contextResponse(429, { error: 'AI rate limit reached. Please wait and try again.', code: 'ai_rate_limited' }),
      },
    })
    const error = await callAiAgent({ contents: [] }).catch((err: Error) => err)
    expect((error as Error).message).toContain('too many requests')
    expect((error as Error).message).not.toContain('unavailable')
  })

  it('shows a bad-request message for 400', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: contextResponse(400, { error: 'The AI request was invalid.', code: 'ai_bad_request' }),
      },
    })
    const error = await callAiAgent({ contents: [] }).catch((err: Error) => err)
    expect((error as Error).message).toContain('could not process that request')
  })

  it('does not describe authentication failures as unavailable', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: contextResponse(500, { error: 'AI agent is not configured.', code: 'ai_auth_error' }),
      },
    })
    const error = await callAiAgent({ contents: [] }).catch((err: Error) => err)
    expect((error as Error).message).toContain('not available right now')
    expect((error as Error).message).not.toContain('temporarily unavailable')
  })

  it('shows a connection message when the function cannot be reached', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'Failed to send a request to the Edge Function' } })
    const error = await callAiAgent({ contents: [] }).catch((err: Error) => err)
    expect((error as Error).message).toContain('Check your connection')
  })
})

describe('friendlyAiErrorMessage', () => {
  it('maps unavailability and 503 text', () => {
    expect(friendlyAiErrorMessage('Gemini returned 503')).toContain('temporarily unavailable')
    expect(friendlyAiErrorMessage('Model overloaded')).toContain('temporarily unavailable')
  })

  it('maps quota and rate-limit text', () => {
    expect(friendlyAiErrorMessage('429 quota exceeded')).toContain('too many requests')
    expect(friendlyAiErrorMessage('AI rate limit reached')).toContain('too many requests')
  })

  it('maps timeouts and 504 responses to a took-too-long message', () => {
    expect(friendlyAiErrorMessage('AI request timed out')).toContain('took too long')
    expect(friendlyAiErrorMessage('The AI assistant took too long to respond.')).toContain('took too long')
    expect(friendlyAiErrorMessage('Edge Function returned 504')).toContain('took too long')
  })

  it('maps bad requests and sessions', () => {
    expect(friendlyAiErrorMessage('400 invalid argument')).toContain('could not process')
    expect(friendlyAiErrorMessage('Invalid or expired session')).toContain('sign in again')
  })

  it('falls back to a generic message', () => {
    expect(friendlyAiErrorMessage('something odd happened')).toBe('The AI assistant ran into a problem. Please try again.')
  })
})
