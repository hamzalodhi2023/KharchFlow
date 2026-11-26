import { describe, expect, it } from 'vitest'
import {
  addMoney,
  formatMoney,
  fromMinorUnits,
  moneyEquals,
  parseAmountInput,
  subtractMoney,
  sumMoney,
  toMinorUnits,
  usedPercent,
} from './money'

describe('money helpers', () => {
  it('converts to integer minor units without float drift', () => {
    expect(toMinorUnits(19.99)).toBe(1999)
    expect(toMinorUnits(0.1 + 0.2)).toBe(30)
    expect(fromMinorUnits(1999)).toBe(19.99)
  })

  it('sums amounts exactly where naive floats would drift', () => {
    // 0.1 + 0.2 === 0.30000000000000004 in binary floating point.
    expect(sumMoney([0.1, 0.2])).toBe(0.3)
    expect(addMoney(1234.56, 0.44)).toBe(1235)
    expect(sumMoney([null, undefined, 1000])).toBe(1000)
  })

  it('subtracts with two-decimal precision', () => {
    expect(subtractMoney(2000, 800)).toBe(1200)
    expect(subtractMoney(0.3, 0.1)).toBe(0.2)
  })

  it('compares amounts by minor units', () => {
    expect(moneyEquals(0.1 + 0.2, 0.3)).toBe(true)
    // Sub-cent float noise is ignored; a real cent difference is not.
    expect(moneyEquals(1.001, 1)).toBe(true)
    expect(moneyEquals(1.02, 1)).toBe(false)
  })

  it('computes budget usage and guards against a zero limit', () => {
    expect(usedPercent(800, 2000)).toBe(40)
    expect(usedPercent(250, 200)).toBe(125)
    expect(usedPercent(50, 0)).toBe(0)
  })

  it('formats money in the supplied currency', () => {
    expect(formatMoney(1234.5, 'USD')).toContain('1,234.50')
    expect(formatMoney(null, 'USD')).toContain('0.00')
    // An unknown currency must not throw.
    expect(formatMoney(10, 'XXX')).toContain('10.00')
  })

  it('parses user input strictly to two decimals', () => {
    expect(parseAmountInput('1,234.50')).toBe(1234.5)
    expect(parseAmountInput(' 12 ')).toBe(12)
    expect(parseAmountInput('12.345')).toBeNull()
    expect(parseAmountInput('abc')).toBeNull()
    expect(parseAmountInput('')).toBeNull()
  })
})
