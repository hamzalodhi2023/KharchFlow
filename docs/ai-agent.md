# AI Finance Agent

KharchFlow includes an AI Finance Agent powered by Google Gemini. It runs as a
Supabase Edge Function (`supabase/functions/ai-agent`) so the `GEMINI_API_KEY`
never reaches the browser. Tool execution happens client-side through the
existing offline-first services, and every AI-generated argument is validated
with Zod before it is applied.

## Capabilities

- Text chat and voice input/output (Web Speech API, free, browser-supported).
- Understands English, Urdu and Roman Urdu.
- Reads real data: accounts/balances, monthly summaries, top spending categories,
  upcoming bills, savings progress.
- Creates transactions, budgets, savings goals, contributions, bills.
- Deletes transactions and marks bills paid only after explicit confirmation.
- Offline: shows an unavailable message and never queues ambiguous AI commands.

## Configuration

1. Get a free Gemini API key from Google AI Studio.
2. Store it as a Supabase secret (never in the repo or `VITE_` variables):

   ```bash
   npx supabase secrets set GEMINI_API_KEY=<your-key>
   # optional (defaults shown)
   npx supabase secrets set GEMINI_MODEL=gemini-3.8-flash
   npx supabase secrets set GEMINI_FALLBACK_MODEL=gemini-3.6-flash
   ```

   The primary and fallback models must both be currently available on the
   Gemini API free tier. `gemini-3.5-flash` is deprecated (requests route to
   `gemini-3.6-flash`), so do not use it as the primary model.

3. For local development, copy `supabase/.env.example` to `supabase/.env`,
   fill in `GEMINI_API_KEY`, then serve:

   ```bash
   npx supabase functions serve ai-agent --env-file supabase/.env
   ```

4. The frontend uses the existing `VITE_SUPABASE_URL` and publishable key; no
   new frontend env vars are required.

## Safety

- The API key is read only inside the Edge Function and is never logged.
- All tool arguments are validated with Zod before execution.
- Destructive actions (delete transaction, mark bill paid) require confirmation.
- The agent only accesses the authenticated user's data via RLS.
- No arbitrary SQL or code is executed.

## Limitations

- Voice recognition depends on browser support (Chrome/Edge). Safari/Firefox may
  lack `SpeechRecognition`; text input always works.
- Urdu speech recognition support varies by browser.
- Requires an internet connection for AI responses; existing app features work
  offline.
- Gemini free-tier rate limits apply; the agent surfaces 429 errors gracefully.
- `503 UNAVAILABLE` responses are retried up to 3 times with exponential
  backoff (500ms, 1s, 2s, plus jitter). If the primary model stays unavailable
  or is retired (404), the agent automatically retries against
  `GEMINI_FALLBACK_MODEL`.
- `429`, `400` and authentication failures are reported as their own errors;
  they are not retried and are not reported as a 503.
