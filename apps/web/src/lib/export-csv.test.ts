import { describe, expect, it } from 'vitest'
import {
  buildExportCsv,
  formatCsvAmount,
  openingBalanceRows,
  TRANSACTION_HEADERS,
  type ExportAccountRow,
  type ExportTransactionRow,
} from './export-csv'

function transaction(overrides: Partial<ExportTransactionRow> = {}): ExportTransactionRow {
  return {
    transaction_date: '2026-03-04',
    title: 'Groceries',
    type: 'expense',
    amount: 1250.5,
    payment_method: 'cash',
    description: null,
    notes: null,
    category: { name: 'Food' },
    account: { name: 'Cash' },
    transfer_account: null,
    ...overrides,
  }
}

function accounts(): ExportAccountRow[] {
  return [
    { name: 'Cash', opening_balance: 5000, opening_date: '2026-01-01', currency: 'PKR' },
    { name: 'Bank', opening_balance: 0, opening_date: '2026-02-01', currency: 'PKR' },
    { name: 'Wallet', opening_balance: 250.5, opening_date: null, currency: 'PKR' },
  ]
}

describe('CSV export', () => {
  it('keeps the existing transaction header and column order', () => {
    const csv = buildExportCsv([transaction()], accounts(), 'PKR')
    const [header] = csv.split('\r\n')
    expect(header).toBe(TRANSACTION_HEADERS.join(','))
    expect(header).toBe(
      'Date,Title,Type,Amount,Currency,Category,Account,Transfer Account,Payment Method,Description,Notes',
    )
  })

  it('writes every account opening balance, including zero, as a separate section', () => {
    const csv = buildExportCsv([transaction()], accounts(), 'PKR')
    expect(csv).toContain('Account opening balances (not included in transaction totals)')
    expect(csv).toContain('Account,Opening Balance,Currency,Opening Date')
    expect(csv).toContain('Cash,5000.00,PKR,2026-01-01')
    expect(csv).toContain('Bank,0.00,PKR,2026-02-01')
    expect(csv).toContain('Wallet,250.50,PKR,')
  })

  it('never counts opening balances as transactions or adds them to transaction rows', () => {
    const csv = buildExportCsv([transaction()], accounts(), 'PKR')
    const [transactionSection] = csv.split('\r\n\r\n')
    const transactionLines = (transactionSection ?? '').split('\r\n').filter(Boolean)
    // header + one transaction; opening balances are not in this block
    expect(transactionLines).toHaveLength(2)
    expect(transactionSection).not.toContain('Cash,5000.00')
    expect(transactionSection).not.toContain('Total opening balance')
  })

  it('reports an explicit total that is the sum of opening balances only', () => {
    const { total, rows } = openingBalanceRows(accounts(), 'PKR')
    expect(rows).toHaveLength(3)
    expect(total).toBe('5250.50')
    const csv = buildExportCsv([], accounts(), 'PKR')
    expect(csv).toContain('Total opening balance,5250.50,PKR,')
  })

  it('formats amounts with exactly two decimals and no thousands separators', () => {
    expect(formatCsvAmount(1250.5)).toBe('1250.50')
    expect(formatCsvAmount('0')).toBe('0.00')
    expect(formatCsvAmount(null)).toBe('0.00')
    expect(formatCsvAmount(1234567.891)).toBe('1234567.89')
  })

  it('keeps Urdu and other Unicode text intact and does not emit a BOM', () => {
    const csv = buildExportCsv(
      [transaction({ title: 'گھریلو سامان', notes: 'دکان سے خریدا', category: { name: 'خوراک' } })],
      [{ name: 'بینک', opening_balance: 100, opening_date: '2026-01-05', currency: 'PKR' }],
      'PKR',
    )
    expect(csv).toContain('گھریلو سامان')
    expect(csv).toContain('خوراک')
    expect(csv).toContain('بینک,100.00,PKR,2026-01-05')
    // The download layer adds exactly one UTF-8 BOM.
    expect(csv.charCodeAt(0)).not.toBe(0xfeff)
  })

  it('escapes formula-like text so spreadsheets cannot execute it', () => {
    const csv = buildExportCsv([transaction({ title: '=SUM(A1:A2)' })], [], 'PKR')
    expect(csv).toContain("'=SUM(A1:A2)")
  })

  it('handles accounts without an opening date and empty account lists', () => {
    const csv = buildExportCsv([], [{ name: 'Cash', opening_balance: 10 }], 'USD')
    expect(csv).toContain('Cash,10.00,USD,')
    expect(csv).toContain('Total opening balance,10.00,USD,')
    expect(() => buildExportCsv([], [], 'PKR')).not.toThrow()
  })
})
