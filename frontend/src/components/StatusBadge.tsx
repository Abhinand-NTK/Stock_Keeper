import type { OrderStatus } from '../api/types'
import { Badge, type BadgeTone } from './ui/primitives'

const TONES: Record<OrderStatus, BadgeTone> = {
  DRAFT: 'gray',
  CONFIRMED: 'blue',
  SHIPPED: 'violet',
  DELIVERED: 'green',
  CANCELLED: 'red',
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={TONES[status]}>{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge tone={active ? 'green' : 'gray'}>{active ? 'Active' : 'Inactive'}</Badge>
}

export function StockBadge({ quantity, reorderLevel }: { quantity: number; reorderLevel: number }) {
  if (quantity === 0) return <Badge tone="red">Out of stock</Badge>
  if (quantity <= reorderLevel) return <Badge tone="amber">Low · {quantity}</Badge>
  return <span className="tabular-nums">{quantity}</span>
}
