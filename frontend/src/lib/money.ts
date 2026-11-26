/**
 * Exact money arithmetic for the order builder.
 *
 * Prices arrive as decimal strings with at most 2 places. Converting them to
 * integer cents keeps totals exact (0.1 + 0.2 problems never appear) and
 * matches the server's Decimal maths, so the live total equals what the API
 * will compute.
 */

export function toCents(value: string): number {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!match) throw new Error(`Invalid money value: ${value}`)
  const [, sign, whole, fraction = ''] = match
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return sign ? -cents : cents
}

export function fromCents(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

export function lineTotal(unitPrice: string, quantity: number): string {
  return fromCents(toCents(unitPrice) * quantity)
}

export function orderTotal(lines: Array<{ unitPrice: string; quantity: number }>): string {
  return fromCents(lines.reduce((sum, line) => sum + toCents(line.unitPrice) * line.quantity, 0))
}
