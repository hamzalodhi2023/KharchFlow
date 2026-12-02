import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { buttonStyles } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/page-header'
import { isOffline } from '@/offline/api'
import { callAiAgent, friendlyAiErrorMessage, type GeminiContent, type GeminiContentPart, type GeminiResponse } from '@/services/ai-agent'
import { AI_TOOLS, executeConfirmed, executeTool, type ToolResult } from './ai-tools'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  text: string
  pending?: boolean
}

const SUGGESTED = [
  'What is my current balance?',
  'Mera current balance kitna hai?',
  'Add 5000 rupees grocery expense.',
  'Is month kitna kharcha hua?',
  'Show my top spending categories.',
  'Mujhe laptop ke liye savings goal bana do, target 100000.',
]

// Bounds one chat turn: Gemini may ask for tools repeatedly, but never more than
// this many round trips or tool executions inside a single user message.
const MAX_AGENT_ROUNDS = 6
const MAX_TOOL_CALLS_PER_TURN = 12
const TOOL_LIMIT_MESSAGE =
  'I stopped because this request needed too many actions at once. Please ask me to continue if you still need more.'

const SYSTEM_INSTRUCTION =
  'You are KharchFlow AI Finance Agent, a helpful, accurate assistant for a personal finance app. ' +
  'You understand English, Urdu, and Roman Urdu. You have tools to read and modify the user data. ' +
  'Always use tools to fetch real data before answering financial questions; never invent numbers. ' +
  'Before creating or modifying records, summarize what you will do and ask for confirmation when the action is destructive or sensitive. ' +
  'Use delete_transaction / mark_bill_paid tools only after the user explicitly confirms. ' +
  'Keep responses concise and clear. Format money with the user currency when known.'

function uid(): string {
  return Math.random().toString(36).slice(2)
}

export function AiPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: uid(), role: 'assistant', text: 'Hi! I am your KharchFlow AI Finance Agent. Ask me about balances, spending, budgets, savings, or bills. You can type or use the microphone.' },
  ])
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const [offline, setOffline] = useState(isOffline())
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [pendingConfirm, setPendingConfirm] = useState<{ action: string; payload: Record<string, unknown>; message: string } | null>(null)
  const recognitionRef = useRef<any>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const historyRef = useRef<GeminiContent[]>([])

  useEffect(() => {
    const onOnline = () => setOffline(false)
    const onOffline = () => setOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, thinking, interim])

  const speak = useCallback((text: string) => {
    if (!voiceEnabled) return
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    try {
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'en-US'
      window.speechSynthesis.speak(u)
    } catch {
      // ignore
    }
  }, [voiceEnabled])

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }, [])

  const runTurn = useCallback(async (userText: string) => {
    if (!userText.trim()) return
    if (isOffline()) {
      setMessages((m) => [...m, { id: uid(), role: 'user', text: userText }, { id: uid(), role: 'assistant', text: 'You are offline. The AI agent needs an internet connection.' }])
      return
    }

    setMessages((m) => [...m, { id: uid(), role: 'user', text: userText }])
    setThinking(true)

    const contents: GeminiContent[] = [...historyRef.current, { role: 'user', parts: [{ text: userText }] }]

    let finalText = ''
    let iterations = 0
    let toolCalls = 0
    try {
      while (iterations < MAX_AGENT_ROUNDS) {
        iterations++
        const resp: GeminiResponse = await callAiAgent({
          contents,
          tools: AI_TOOLS,
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          generationConfig: { temperature: 0.4 },
        })

        const candidate = resp.candidates?.[0]
        const parts = candidate?.content?.parts ?? []
        // append model turn
        contents.push({ role: 'model', parts })

        const functionCalls = parts.filter((p) => p.functionCall)
        if (functionCalls.length === 0) {
          finalText = parts.map((p) => p.text ?? '').join('').trim()
          break
        }

        // execute tools
        const functionResponses: GeminiContentPart[] = []
        let toolLimitReached = false
        for (const fc of functionCalls) {
          const name = fc.functionCall!.name
          if (toolCalls >= MAX_TOOL_CALLS_PER_TURN) {
            toolLimitReached = true
            functionResponses.push({
              functionResponse: { name, response: { error: 'tool_call_limit_reached' } },
            })
            continue
          }
          toolCalls++
          const args = (fc.functionCall!.args ?? {}) as Record<string, unknown>
          const result: ToolResult = await executeTool(name, args)
          if (result.kind === 'confirm') {
            setPendingConfirm({ action: result.action, payload: result.payload, message: result.message })
            // pause: send a function response indicating confirmation required
            functionResponses.push({
              functionResponse: { name, response: { status: 'requires_confirmation', message: result.message } },
            })
            continue
          }
          if (result.kind === 'error') {
            functionResponses.push({ functionResponse: { name, response: { error: result.error } } })
          } else {
            functionResponses.push({ functionResponse: { name, response: { data: result.data, summary: result.summary } } })
          }
        }
        contents.push({ role: 'user', parts: functionResponses })
        if (toolLimitReached) {
          finalText = TOOL_LIMIT_MESSAGE
          break
        }
      }

      if (!finalText) finalText = 'Done.'
      historyRef.current = contents
      setMessages((m) => [...m, { id: uid(), role: 'assistant', text: finalText }])
      speak(finalText)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setMessages((m) => [...m, { id: uid(), role: 'assistant', text: friendlyAiErrorMessage(msg) }])
    } finally {
      setThinking(false)
    }
  }, [speak])

  const handleSend = useCallback(() => {
    const text = input.trim()
    if (!text || thinking) return
    setInput('')
    void runTurn(text)
  }, [input, thinking, runTurn])

  const handleConfirm = useCallback(async () => {
    if (!pendingConfirm) return
    setThinking(true)
    try {
      const result = await executeConfirmed(pendingConfirm.action, pendingConfirm.payload)
      const msg = result.kind === 'ok' ? result.summary : `Error: ${result.kind === 'error' ? result.error : 'Failed'}`
      setMessages((m) => [...m, { id: uid(), role: 'assistant', text: msg }])
      if (result.kind === 'ok') speak(msg)
    } finally {
      setPendingConfirm(null)
      setThinking(false)
    }
  }, [pendingConfirm, speak])

  const handleCancelConfirm = useCallback(() => {
    setPendingConfirm(null)
    setMessages((m) => [...m, { id: uid(), role: 'assistant', text: 'Action cancelled.' }])
  }, [])

  // Voice recognition
  const startListening = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) {
      setMessages((m) => [...m, { id: uid(), role: 'system', text: 'Voice recognition is not supported in this browser. Please type your message.' }])
      return
    }
    const rec = new SR()
    rec.lang = 'en-US'
    rec.interimResults = true
    rec.continuous = false
    rec.onstart = () => setListening(true)
    rec.onend = () => setListening(false)
    rec.onerror = () => setListening(false)
    rec.onresult = (e: any) => {
      let finalText = ''
      let interimText = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) finalText += t
        else interimText += t
      }
      setInterim(interimText)
      if (finalText) {
        setInterim('')
        setInput((prev) => (prev ? prev + ' ' : '') + finalText)
      }
    }
    recognitionRef.current = rec
    try {
      rec.start()
    } catch {
      setListening(false)
    }
  }, [])

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop()
    } catch {
      // ignore
    }
    setListening(false)
  }, [])

  return (
    <div className="flex h-full flex-col gap-4">
      <PageHeader title="AI Finance Agent" description="Chat, voice, and actions powered by Gemini." />

      {offline ? (
        <div className="rounded-lg border border-caution/30 bg-caution-soft px-3 py-2 text-sm text-caution">
          You are offline. The AI agent needs an internet connection.
        </div>
      ) : null}

      <Card className="flex flex-1 flex-col overflow-hidden">
        <CardContent className="flex flex-1 flex-col gap-3 pt-4">
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    m.role === 'user'
                      ? 'bg-brand text-white'
                      : m.role === 'system'
                        ? 'bg-canvas text-ink-muted'
                        : 'bg-surface border border-line text-ink'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {thinking ? (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-line bg-surface px-3 py-2 text-sm text-ink-muted">
                  Thinking…
                </div>
              </div>
            ) : null}
            {interim ? (
              <div className="text-xs text-ink-subtle italic">{interim}</div>
            ) : null}
          </div>

          {pendingConfirm ? (
            <div className="rounded-lg border border-caution/40 bg-caution-soft p-3 text-sm">
              <p className="font-medium text-ink">{pendingConfirm.message}</p>
              <div className="mt-2 flex gap-2">
                <button className={buttonStyles({ size: 'sm' })} onClick={handleConfirm} disabled={thinking}>
                  Confirm
                </button>
                <button className={buttonStyles({ size: 'sm', variant: 'outline' })} onClick={handleCancelConfirm}>
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED.map((s) => (
              <button
                key={s}
                type="button"
                className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-ink-muted hover:bg-canvas"
                onClick={() => void runTurn(s)}
                disabled={thinking || offline}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex items-end gap-2">
            <textarea
              className="flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand/40"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
              placeholder="Type a message…"
              disabled={thinking}
            />
            <button
              type="button"
              className={buttonStyles({ size: 'sm', variant: listening ? 'danger' : 'outline' })}
              onClick={listening ? stopListening : startListening}
              aria-label={listening ? 'Stop listening' : 'Start voice input'}
              disabled={thinking}
            >
              {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>
            <button
              type="button"
              className={buttonStyles({ size: 'sm', variant: voiceEnabled ? 'outline' : 'ghost' })}
              onClick={() => {
                if (voiceEnabled) {
                  setVoiceEnabled(false)
                  stopSpeaking()
                } else {
                  setVoiceEnabled(true)
                }
              }}
              aria-label={voiceEnabled ? 'Mute voice' : 'Enable voice'}
            >
              {voiceEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </button>
            <button
              type="button"
              className={buttonStyles({ size: 'sm' })}
              onClick={handleSend}
              disabled={thinking || !input.trim()}
              aria-label="Send"
            >
              <Send className="size-4" />
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
