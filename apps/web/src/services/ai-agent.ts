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

/**
 * Call the AI agent edge function. Returns the raw Gemini generateContent
 * response. Throws on network/auth/quota errors so callers can react.
 */
export async function callAiAgent(request: GeminiGenerateRequest): Promise<GeminiResponse> {
  const { data, error } = await supabase.functions.invoke<GeminiResponse>('ai-agent', {
    body: request,
  })

  if (error) {
    // supabase-js wraps non-2xx as FunctionsHttpError with a context response.
    // Surface the real status/body (e.g. model-not-available) instead of the
    // generic wrapper message.
    let message = (error as { message?: string }).message ?? 'AI request failed'
    const context = (error as { context?: Response }).context
    if (context && typeof context.text === 'function') {
      try {
        const raw = await context.text()
        const parsed = JSON.parse(raw) as { error?: string; message?: string }
        if (parsed?.error) message = parsed.error
        else if (parsed?.message) message = parsed.message
        else if (raw) message = raw
      } catch {
        // fall back to wrapper message
      }
    }
    throw new Error(message)
  }
  if (!data) throw new Error('Empty AI response')
  if (data.error) throw new Error(data.error)
  return data
}
