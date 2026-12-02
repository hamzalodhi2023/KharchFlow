import { describe, it, expect, vi } from 'vitest'

import {
  backoffDelay,
  DEFAULT_FALLBACK_MODEL,
  DEFAULT_MODEL,
  generateContent,
  MAX_RETRIES,
  resolveModels,
} from '../../supabase/functions/ai-agent/gemini'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    text: async () => JSON.stringify(body),
  } as unknown as Response
}

const successBody = { candidates: [{ content: { parts: [{ text: 'ok' }] } }] }

function requestUrl(url: Parameters<typeof fetch>[0]): string {
  return typeof url === 'string' ? url : url instanceof URL ? url.toString() : url.url
}

describe('Gemini model resolution', () => {
  it('uses the current stable Flash model and fallback by default', () => {
    expect(DEFAULT_MODEL).toBe('gemini-3.8-flash')
    expect(DEFAULT_FALLBACK_MODEL).toBe('gemini-3.6-flash')
    expect(resolveModels(undefined, undefined)).toEqual(['gemini-3.8-flash', 'gemini-3.6-flash'])
  })

  it('de-duplicates an identical fallback and ignores blank values', () => {
    expect(resolveModels('gemini-3.6-flash', 'gemini-3.6-flash')).toEqual(['gemini-3.6-flash'])
    expect(resolveModels('  ', '  ')).toEqual([DEFAULT_MODEL, DEFAULT_FALLBACK_MODEL])
  })

  it('uses exponential backoff with a cap', () => {
    expect(backoffDelay(0, () => 0)).toBe(500)
    expect(backoffDelay(1, () => 0)).toBe(1000)
    expect(backoffDelay(2, () => 0)).toBe(2000)
    expect(backoffDelay(3, () => 0)).toBe(4000)
    expect(backoffDelay(10, () => 0)).toBe(4000)
  })
})

describe('generateContent retry and fallback', () => {
  it('retries 503 up to 3 times and then succeeds', async () => {
    let call = 0
    const fetchImpl = vi.fn(async () => {
      call++
      return call < 4 ? jsonResponse(503, { error: { message: 'unavailable' } }) : jsonResponse(200, successBody)
    }) as unknown as typeof fetch
    const sleepImpl = vi.fn(async () => {})

    const result = await generateContent({
      apiKey: 'test-key',
      payload: { contents: [] },
      fetchImpl,
      sleepImpl,
    })

    expect(result.status).toBe(200)
    expect(result.model).toBe(DEFAULT_MODEL)
    expect(result.attempts).toBe(4) // 1 initial + 3 retries
    expect(fetchImpl).toHaveBeenCalledTimes(4)
    expect(sleepImpl).toHaveBeenCalledTimes(3)
    const delays = sleepImpl.mock.calls.map((c) => c[0] as number)
    expect(delays[0]).toBeGreaterThanOrEqual(500)
    expect(delays[0]).toBeLessThan(750)
    expect(delays[1]).toBeGreaterThanOrEqual(1000)
    expect(delays[1]).toBeLessThan(1250)
    expect(delays[2]).toBeGreaterThanOrEqual(2000)
    expect(delays[2]).toBeLessThan(2250)
  })

  it('falls back to the secondary model after the primary exhausts its retries', async () => {
    const calls: string[] = []
    const fetchImpl = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      const model = requestUrl(url)
      calls.push(model)
      if (model.includes(DEFAULT_MODEL)) return jsonResponse(503, { error: { message: 'unavailable' } })
      return jsonResponse(200, successBody)
    }) as unknown as typeof fetch

    const result = await generateContent({
      apiKey: 'test-key',
      payload: { contents: [] },
      fetchImpl,
      sleepImpl: async () => {},
    })

    expect(result.status).toBe(200)
    expect(result.model).toBe(DEFAULT_FALLBACK_MODEL)
    expect(result.attempts).toBe(1)
    expect(calls).toHaveLength(MAX_RETRIES + 2) // 4 primary attempts + 1 fallback
    expect(calls[calls.length - 1]).toContain(DEFAULT_FALLBACK_MODEL)
  })

  it('falls back immediately when the primary model is 404 (gone)', async () => {
    let call = 0
    const fetchImpl = vi.fn(async () => {
      call++
      return call === 1 ? jsonResponse(404, { error: { message: 'model not found' } }) : jsonResponse(200, successBody)
    }) as unknown as typeof fetch
    const sleepImpl = vi.fn(async () => {})

    const result = await generateContent({
      apiKey: 'test-key',
      payload: { contents: [] },
      fetchImpl,
      sleepImpl,
    })

    expect(result.status).toBe(200)
    expect(result.model).toBe(DEFAULT_FALLBACK_MODEL)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(sleepImpl).not.toHaveBeenCalled()
  })

  it('reports 503 only after both models are exhausted', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(503, { error: { message: 'unavailable' } })) as unknown as typeof fetch
    const result = await generateContent({
      apiKey: 'test-key',
      payload: { contents: [] },
      fetchImpl,
      sleepImpl: async () => {},
    })

    expect(result.status).toBe(503)
    expect(result.model).toBe(DEFAULT_FALLBACK_MODEL)
    expect(fetchImpl).toHaveBeenCalledTimes((MAX_RETRIES + 1) * 2)
  })

  it.each([
    [429, 'rate limit'],
    [400, 'invalid argument'],
    [401, 'bad key'],
    [403, 'forbidden'],
  ])('does not retry or fall back on %i', async (status) => {
    const fetchImpl = vi.fn(async () => jsonResponse(status, { error: { message: 'nope' } })) as unknown as typeof fetch
    const sleepImpl = vi.fn(async () => {})
    const result = await generateContent({
      apiKey: 'test-key',
      payload: { contents: [] },
      fetchImpl,
      sleepImpl,
    })

    expect(result.status).toBe(status)
    expect(result.model).toBe(DEFAULT_MODEL)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(sleepImpl).not.toHaveBeenCalled()
  })

  it('retries network failures but does not switch models', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('socket hang up')
    }) as unknown as typeof fetch
    const sleepImpl = vi.fn(async () => {})
    const result = await generateContent({
      apiKey: 'test-key',
      payload: { contents: [] },
      fetchImpl,
      sleepImpl,
    })

    expect(result.status).toBe(502)
    expect(result.model).toBe(DEFAULT_MODEL)
    expect(fetchImpl).toHaveBeenCalledTimes(MAX_RETRIES + 1)
    expect(sleepImpl).toHaveBeenCalledTimes(MAX_RETRIES)
  })

  it('honours a Retry-After header instead of the computed backoff', async () => {
    let call = 0
    const fetchImpl = vi.fn(async () => {
      call++
      if (call === 1) {
        return {
          ok: false,
          status: 503,
          headers: new Headers({ 'retry-after': '2' }),
          text: async () => JSON.stringify({ error: { message: 'busy' } }),
        } as unknown as Response
      }
      return jsonResponse(200, successBody)
    }) as unknown as typeof fetch
    const sleepImpl = vi.fn(async () => {})

    const result = await generateContent({
      apiKey: 'test-key',
      payload: { contents: [] },
      fetchImpl,
      sleepImpl,
    })

    expect(result.status).toBe(200)
    expect(sleepImpl.mock.calls.map((c) => c[0])).toEqual([2000])
  })
})
