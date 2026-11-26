import { describe, expect, it } from 'vitest'

import { fromCents, lineTotal, orderTotal, toCents } from './money'

describe('money', () => {
  it('converts decimal strings to integer cents', () => {
    expect(toCents('12.50')).toBe(1250)
    expect(toCents('0.1')).toBe(10)
    expect(toCents('7')).toBe(700)
    expect(toCents('-3.05')).toBe(-305)
    expect(() => toCents('1.234')).toThrow()
  })

  it('formats cents back to decimal strings', () => {
    expect(fromCents(1250)).toBe('12.50')
    expect(fromCents(5)).toBe('0.05')
    expect(fromCents(0)).toBe('0.00')
  })

  it('computes exact line and order totals (no float drift)', () => {
    expect(lineTotal('0.10', 3)).toBe('0.30') // 0.1 * 3 in floats is 0.30000000000000004
    expect(orderTotal([
      { unitPrice: '12.50', quantity: 3 },
      { unitPrice: '3.99', quantity: 1 },
      { unitPrice: '0.10', quantity: 0 },
    ])).toBe('41.49')
  })
})
