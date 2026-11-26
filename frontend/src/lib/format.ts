const moneyFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Format a decimal string from the API ("1234.50") for display. */
export function formatMoney(value: string | number): string {
  return moneyFormatter.format(typeof value === 'string' ? Number(value) : value)
}

export function formatDate(value: string): string {
  // Plain dates ("2026-11-26") are parsed as local dates, not UTC midnight.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value)
  return dateFormatter.format(date)
}

export function formatDateTime(value: string): string {
  return dateTimeFormatter.format(new Date(value))
}
