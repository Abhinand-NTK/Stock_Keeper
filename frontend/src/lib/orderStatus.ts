import type { OrderStatus } from '../api/types'

/**
 * Each order status owns one categorical chart slot (fixed lifecycle order),
 * so a status has the same colour in badges and in dashboard charts.
 */
export const STATUS_COLOR: Record<OrderStatus, string> = {
  DRAFT: 'var(--color-series-1)',
  CONFIRMED: 'var(--color-series-2)',
  SHIPPED: 'var(--color-series-3)',
  DELIVERED: 'var(--color-series-4)',
  CANCELLED: 'var(--color-series-5)',
}

export function statusLabel(status: OrderStatus): string {
  return status.charAt(0) + status.slice(1).toLowerCase()
}
