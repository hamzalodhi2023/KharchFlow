// =============================================================================
// export-report - Supabase Edge Function (Deno + TypeScript)
//
// Streams a CSV export of the authenticated user's transactions for a date
// range. It uses the caller's JWT with the public anon key, so PostgREST runs
// every query under that user's RLS policies. No service-role key is used or
// needed.
//
// Request
//   GET  /functions/v1/export-report?start=2026-01-01&end=2026-01-31
//   POST /functions/v1/export-report  { "start": "...", "end": "...", "type": "expense" }
//
// Auth: Authorization: Bearer <access_token>
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import { corsHeaders } from '../_shared/cors.ts'
import { toCsv } from '../_shared/csv.ts'

const MAX_RANGE_DAYS = 366
const PAGE_SIZE = 1000
const MAX_ROWS = 20_000

interface ExportRequest {
  start: string
  end: string
  type?: 'income' | 'expense' | 'transfer'
}

interface AccountRow {
  name: string
  opening_balance: number | string | null
  opening_date?: string | null
  currency?: string | null
}

interface TransactionRow {
  id: string
  transaction_date: string
  title: string
  type: string
  amount: number | string
  payment_method: string | null
  description: string | null
  notes: string | null
  category: { name: string } | null
  account: { name: string } | null
  transfer_account: { name: string } | null
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function daysBetween(start: string, end: string): number {
  const startMs = Date.parse(`${start}T00:00:00Z`)
  const endMs = Date.parse(`${end}T00:00:00Z`)
  return Math.round((endMs - startMs) / 86_400_000)
}

async function readRequest(request: Request): Promise<ExportRequest | null> {
  const url = new URL(request.url)

  if (request.method === 'GET') {
    const start = url.searchParams.get('start')
    const end = url.searchParams.get('end')
    if (!start || !end) return null
    const type = url.searchParams.get('type') ?? undefined
    return { start, end, ...(type ? { type: type as ExportRequest['type'] } : {}) }
  }

  try {
    const body = (await request.json()) as Partial<ExportRequest>
    if (!body.start || !body.end) return null
    return {
      start: body.start,
      end: body.end,
      ...(body.type ? { type: body.type } : {}),
    }
  } catch {
    return null
  }
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'GET' && request.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed' })
  }

  const authorization = request.headers.get('Authorization')
  if (!authorization?.toLowerCase().startsWith('bearer ')) {
    return jsonResponse(401, { error: 'Missing bearer token' })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')

  if (!supabaseUrl || !anonKey) {
    console.error('export-report: SUPABASE_URL or SUPABASE_ANON_KEY is not configured')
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

  const payload = await readRequest(request)
  if (!payload) {
    return jsonResponse(400, { error: 'start and end dates are required' })
  }

  const { start, end } = payload
  if (!isValidIsoDate(start) || !isValidIsoDate(end)) {
    return jsonResponse(400, { error: 'Dates must use the YYYY-MM-DD format' })
  }
  if (start > end) {
    return jsonResponse(400, { error: 'start must be before or equal to end' })
  }
  if (daysBetween(start, end) > MAX_RANGE_DAYS) {
    return jsonResponse(400, { error: `Date range cannot exceed ${MAX_RANGE_DAYS} days` })
  }
  if (payload.type && !['income', 'expense', 'transfer'].includes(payload.type)) {
    return jsonResponse(400, { error: 'Invalid transaction type' })
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('preferred_currency')
    .eq('id', userData.user.id)
    .maybeSingle()

  if (profileError) {
    console.error('export-report: profile lookup failed', profileError.message)
    return jsonResponse(500, { error: 'Could not load the user profile' })
  }

  const currency = (profile?.preferred_currency as string | undefined) ?? 'PKR'
  const rows: TransactionRow[] = []

  for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
    let query = supabase
      .from('transactions')
      .select(
        'id,transaction_date,title,type,amount,payment_method,description,notes,' +
          'category:categories(name),' +
          'account:accounts!transactions_account_id_fkey(name),' +
          'transfer_account:accounts!transactions_transfer_account_id_fkey(name)',
      )
      .gte('transaction_date', start)
      .lte('transaction_date', end)
      .order('transaction_date', { ascending: true })
      .order('created_at', { ascending: true })
      // Stable unique tiebreaker: without it a page boundary inside a group of
      // identical timestamps can duplicate or skip rows across pages.
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)

    if (payload.type) {
      query = query.eq('type', payload.type)
    }

    const { data, error } = await query

    if (error) {
      console.error('export-report: transaction query failed', error.message)
      return jsonResponse(500, { error: 'Could not load transactions' })
    }

    const page = (data ?? []) as unknown as TransactionRow[]
    rows.push(...page)

    if (page.length < PAGE_SIZE) break
  }

  if (rows.length >= MAX_ROWS) {
    return jsonResponse(413, {
      error: `Export is limited to ${MAX_ROWS} transactions. Narrow the date range.`,
    })
  }

  /**
   * Opening balances are a separate table, never mixed into the transaction
   * rows and never included in any transaction total. The migration that adds
   * opening_date is optional, so the query falls back to created_at.
   */
  let accountRows: AccountRow[] = []
  const withDate = await supabase
    .from('accounts')
    .select('name,opening_balance,opening_date,currency')
    .order('name', { ascending: true })

  if (!withDate.error) {
    accountRows = (withDate.data ?? []) as unknown as AccountRow[]
  } else {
    const fallback = await supabase
      .from('accounts')
      .select('name,opening_balance,currency,created_at')
      .order('name', { ascending: true })
    if (fallback.error) {
      console.error('export-report: accounts query failed', fallback.error.message)
      return jsonResponse(500, { error: 'Could not load accounts' })
    }
    accountRows = (fallback.data ?? []).map((row) => ({
      name: row.name as string,
      opening_balance: row.opening_balance as number,
      currency: row.currency as string,
      opening_date: String(row.created_at).slice(0, 10),
    }))
  }

  const headers = [
    'Date',
    'Title',
    'Type',
    'Amount',
    'Currency',
    'Category',
    'Account',
    'Transfer Account',
    'Payment Method',
    'Description',
    'Notes',
  ]

  const csvRows = rows.map((row) => [
    row.transaction_date,
    row.title,
    row.type,
    row.amount,
    currency,
    row.category?.name ?? '',
    row.account?.name ?? '',
    row.transfer_account?.name ?? '',
    row.payment_method ?? '',
    row.description ?? '',
    row.notes ?? '',
  ])

  let openingTotal = 0
  const openingRows = accountRows.map((account) => {
    const amount = Number(account.opening_balance ?? 0)
    if (Number.isFinite(amount)) openingTotal += amount
    return [
      account.name,
      amount.toFixed(2),
      account.currency || currency,
      account.opening_date ?? '',
    ]
  })

  const transactionSection = toCsv(headers, csvRows)
  const openingSection = toCsv(
    ['Account opening balances (not included in transaction totals)'],
    [
      ['Account', 'Opening Balance', 'Currency', 'Opening Date'],
      ...openingRows,
      ['Total opening balance', openingTotal.toFixed(2), currency, ''],
    ],
  )

  const csv = `${transactionSection}\r\n${openingSection}`
  const filename = `spendwise-transactions-${start}-to-${end}.csv`

  return new Response(`\uFEFF${csv}`, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
})
