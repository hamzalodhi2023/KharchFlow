import { toCsv } from '../../../../supabase/functions/_shared/csv'

/**
 * CSV construction for report exports.
 *
 * Two independent tables are emitted: the transaction records (unchanged field
 * list) and, after a blank line, the opening balance of every account. Opening
 * balances are deliberately *not* merged into the transaction rows and never
 * added to a transaction total, so no figure is counted twice.
 */

export interface ExportTransactionRow {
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

export interface ExportAccountRow {
  name: string
  opening_balance: number | string | null
  opening_date?: string | null
  currency?: string | null
}

export const TRANSACTION_HEADERS = [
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
] as const

export const OPENING_HEADERS = ['Account', 'Opening Balance', 'Currency', 'Opening Date'] as const

/** Two decimal places, always plain (Excel reads it as a number). */
export function formatCsvAmount(value: number | string | null | undefined): string {
  const numeric = typeof value === 'number' ? value : Number(value ?? 0)
  if (!Number.isFinite(numeric)) return '0.00'
  return numeric.toFixed(2)
}

export function transactionRows(
  rows: readonly ExportTransactionRow[],
  currency: string,
): (string | number)[][] {
  return rows.map((row) => [
    row.transaction_date,
    row.title,
    row.type,
    formatCsvAmount(row.amount),
    currency,
    row.category?.name ?? '',
    row.account?.name ?? '',
    row.transfer_account?.name ?? '',
    row.payment_method ?? '',
    row.description ?? '',
    row.notes ?? '',
  ])
}

export function openingBalanceRows(
  accounts: readonly ExportAccountRow[],
  fallbackCurrency: string,
): { rows: string[][]; total: string } {
  let total = 0
  const rows = accounts.map((account) => {
    const amount = Number(account.opening_balance ?? 0)
    if (Number.isFinite(amount)) total += amount
    return [
      account.name,
      formatCsvAmount(account.opening_balance),
      account.currency || fallbackCurrency,
      account.opening_date ?? '',
    ]
  })
  return { rows, total: formatCsvAmount(total) }
}

/**
 * Build the complete CSV text (UTF-8, no BOM — the download layer adds it).
 * The opening balance table is a separate section with its own header row and a
 * labelled total, so spreadsheets and scripts can consume either block alone.
 */
export function buildExportCsv(
  rows: readonly ExportTransactionRow[],
  accounts: readonly ExportAccountRow[],
  currency: string,
): string {
  const transactionSection = toCsv(TRANSACTION_HEADERS, transactionRows(rows, currency))
  const { rows: accountRows, total } = openingBalanceRows(accounts, currency)

  const openingSection = toCsv(
    ['Account opening balances (not included in transaction totals)'],
    [
      [...OPENING_HEADERS],
      ...accountRows,
      ['Total opening balance', total, currency, ''],
    ],
  )

  return `${transactionSection}\r\n${openingSection}`
}
