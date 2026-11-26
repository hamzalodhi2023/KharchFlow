// CSV serialization with formula-injection protection.
//
// Untrusted cell values (titles, notes, category names, ...) are escaped so a
// spreadsheet never evaluates them as formulas: any cell that starts with
// = + - @ TAB or CR is prefixed with a single quote. Plain numbers are left
// untouched so amounts remain numeric in the spreadsheet.
//
// This module is plain TypeScript with no runtime-specific APIs so it can be
// imported by the Edge Function and unit-tested with Vitest.

const FORMULA_TRIGGERS = ['=', '+', '-', '@', '\t', '\r']
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/

function isPlainNumber(text: string): boolean {
  return PLAIN_NUMBER.test(text)
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return ''

  const isNumber = typeof value === 'number'
  let text = typeof value === 'string' ? value : String(value)

  // Normalize line endings so a single record never breaks the CSV layout.
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  if (!isNumber && !isPlainNumber(text) && text.length > 0) {
    const first = text.charAt(0)
    if (FORMULA_TRIGGERS.includes(first)) {
      text = `'${text}`
    }
  }

  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }

  return text
}

export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [headers.map(escapeCsvCell).join(',')]
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','))
  }
  // Trailing CRLF keeps Excel and RFC 4180 parsers happy.
  return `${lines.join('\r\n')}\r\n`
}
