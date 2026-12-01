import type { TransactionType } from '@spendwise/shared'
import { functionUrl, publicApiKey, supabase } from '@/lib/supabase'
import { buildExportCsv, type ExportAccountRow } from '@/lib/export-csv'

const MAX_RANGE_DAYS = 366
const PAGE_SIZE = 500
const MAX_ROWS = 20_000

const EXPORT_SELECT =
  'id,transaction_date,title,type,amount,payment_method,description,notes,' +
  'category:categories(name),' +
  'account:accounts!transactions_account_id_fkey(name),' +
  'transfer_account:accounts!transactions_transfer_account_id_fkey(name)'

interface ExportRow {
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

export interface ExportRequest {
  start: string
  end: string
  type?: TransactionType
}

export interface ExportResult {
  csv: string
  filename: string
  /** Which path produced the file. */
  source: 'edge-function' | 'client'
  /** Set when the Edge Function was expected but unavailable. */
  notice?: string
}

export function isExportFunctionConfigured(): boolean {
  return functionUrl('export-report') !== null
}

function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000)
}

function assertRange(request: ExportRequest): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(request.start) || !/^\d{4}-\d{2}-\d{2}$/.test(request.end)) {
    throw new Error('Choose a valid start and end date.')
  }
  if (request.start > request.end) throw new Error('The start date must be before the end date.')
  if (daysBetween(request.start, request.end) > MAX_RANGE_DAYS) {
    throw new Error(`Choose a range of ${MAX_RANGE_DAYS} days or fewer.`)
  }
}

/**
 * Opening balances live on the accounts table, not on transactions. They are
 * exported as their own section so a transaction total can never include them.
 * Deployments before migration 008 have no opening_date column; those fall back
 * to the account's creation date.
 */
async function fetchOpeningAccounts(): Promise<ExportAccountRow[]> {
  const withDate = await supabase
    .from('accounts')
    .select('name, opening_balance, opening_date, currency')
    .order('name', { ascending: true })

  if (!withDate.error) {
    return (withDate.data ?? []) as unknown as ExportAccountRow[]
  }

  if (!/opening_date/i.test(`${withDate.error.message} ${withDate.error.details ?? ''}`)) {
    throw withDate.error
  }

  const fallback = await supabase
    .from('accounts')
    .select('name, opening_balance, currency, created_at')
    .order('name', { ascending: true })

  if (fallback.error) throw fallback.error

  return (fallback.data ?? []).map((row) => ({
    name: row.name,
    opening_balance: row.opening_balance,
    currency: row.currency,
    opening_date: row.created_at.slice(0, 10),
  }))
}

/**
 * Pull rows with the caller's JWT. RLS decides what is visible, so this path is
 * exactly as safe as the Edge Function's own query.
 */
async function fetchRows(request: ExportRequest): Promise<ExportRow[]> {
  const rows: ExportRow[] = []

  for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
    let query = supabase
      .from('transactions')
      .select(EXPORT_SELECT)
      .gte('transaction_date', request.start)
      .lte('transaction_date', request.end)
      .order('transaction_date', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)

    if (request.type) query = query.eq('type', request.type)

    const { data, error } = await query
    if (error) throw error

    const page = (data ?? []) as unknown as ExportRow[]
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
  }

  if (rows.length >= MAX_ROWS) {
    throw new Error(`Export is limited to ${MAX_ROWS} transactions. Narrow the date range.`)
  }
  return rows
}

async function requestFromFunction(request: ExportRequest): Promise<Response | null> {
  const url = functionUrl('export-report')
  if (!url) return null

  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) throw new Error('Your session has expired. Please sign in again.')

  const params = new URLSearchParams({ start: request.start, end: request.end })
  if (request.type) params.set('type', request.type)

  return fetch(`${url}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: publicApiKey,
    },
  })
}

/**
 * Streams the user's transactions as CSV.
 *
 * The `export-report` Edge Function is the preferred path, but it is not
 * deployed yet. A 404 (function missing) or a transport failure falls back to a
 * client-side export built from the same RLS-scoped query, and reports that in
 * `notice` so the UI can say what happened instead of pretending.
 */
export async function requestExport(request: ExportRequest, currency: string): Promise<ExportResult> {
  assertRange(request)

  const filename = `spendwise-transactions-${request.start}-to-${request.end}.csv`
  let notice: string | undefined

  try {
    const response = await requestFromFunction(request)

    if (response?.ok) {
      const csv = await response.text()
      return { csv, filename, source: 'edge-function' }
    }

    if (response) {
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        let message = 'The export request was rejected.'
        try {
          const body = (await response.json()) as { error?: string }
          if (body.error) message = body.error
        } catch {
          // keep the generic message
        }
        throw new Error(message)
      }
      notice =
        response.status === 404
          ? 'The export-report Edge Function is not deployed yet, so this file was generated in the browser from your own records.'
          : `The export function returned HTTP ${response.status}, so this file was generated in the browser instead.`
    }
  } catch (error) {
    // An explicit rejection from the function is a real error; only transport
    // failures fall back.
    if (error instanceof Error && /rejected|session has expired|Narrow the date range/i.test(error.message)) {
      throw error
    }
    notice =
      'Could not reach the export-report Edge Function, so this file was generated in the browser from your own records.'
  }

  const [rows, accounts] = await Promise.all([fetchRows(request), fetchOpeningAccounts()])
  return {
    csv: buildExportCsv(rows, accounts, currency),
    filename,
    source: 'client',
    ...(notice ? { notice } : {}),
  }
}

/** Trigger a download in the browser without leaking a blob URL. */
export function downloadCsv(csv: string, filename: string): void {
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
