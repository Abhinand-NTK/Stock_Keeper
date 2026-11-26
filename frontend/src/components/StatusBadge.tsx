import type { OrderStatus } from '../api/types'
import { STATUS_COLOR, statusLabel } from '../lib/orderStatus'
import { Badge } from './ui/primitives'

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_COLOR[status] }} aria-hidden />
      {statusLabel(status)}
    </span>
  )
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge tone={active ? 'green' : 'gray'}>{active ? 'Active' : 'Inactive'}</Badge>
}

export function StockBadge({ quantity, reorderLevel }: { quantity: number; reorderLevel: number }) {
  if (quantity === 0) return <Badge tone="red">Out of stock</Badge>
  if (quantity <= reorderLevel) return <Badge tone="amber">Low · {quantity}</Badge>
  return <span className="tabular-nums">{quantity}</span>
}
