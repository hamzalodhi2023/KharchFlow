import { describe, expect, it } from 'vitest'
import { escapeCsvCell, toCsv } from '../../supabase/functions/_shared/csv.ts'

describe('escapeCsvCell', () => {
  it('leaves plain text untouched', () => {
    expect(escapeCsvCell('Groceries')).toBe('Groceries')
  })

  it('quotes cells containing commas, quotes or newlines', () => {
    expect(escapeCsvCell('Coffee, milk')).toBe('"Coffee, milk"')
    expect(escapeCsvCell('He said "hi"')).toBe('"He said ""hi"""')
    expect(escapeCsvCell('line one\nline two')).toBe('"line one\nline two"')
  })

  it('neutralises spreadsheet formula injection', () => {
    expect(escapeCsvCell('=SUM(A1:A3)')).toBe("'=SUM(A1:A3)")
    expect(escapeCsvCell('+1 555 0100')).toBe("'+1 555 0100")
    expect(escapeCsvCell('@import')).toBe("'@import")
    expect(escapeCsvCell('-2+3')).toBe("'-2+3")
    expect(escapeCsvCell('\tcmd')).toBe("'\tcmd")
  })

  it('keeps numeric amounts numeric', () => {
    expect(escapeCsvCell(-1500.5)).toBe('-1500.5')
    expect(escapeCsvCell('-1500.50')).toBe('-1500.50')
    expect(escapeCsvCell(0)).toBe('0')
  })

  it('renders null and undefined as empty cells', () => {
    expect(escapeCsvCell(null)).toBe('')
    expect(escapeCsvCell(undefined)).toBe('')
  })

  it('normalises CRLF so records stay on one line', () => {
    expect(escapeCsvCell('a\r\nb')).toBe('"a\nb"')
  })
})

describe('toCsv', () => {
  it('emits a header row, CRLF line endings and a trailing newline', () => {
    const csv = toCsv(['Date', 'Title'], [['2026-01-02', 'Salary']])
    expect(csv).toBe('Date,Title\r\n2026-01-02,Salary\r\n')
  })

  it('escapes hostile values inside rows', () => {
    const csv = toCsv(['Title', 'Amount'], [['=cmd|\' /C calc\'!A0', 100]])
    expect(csv).toContain("'=cmd|' /C calc'!A0")
  })
})
