import { History, Package } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { toApiError } from '../../api/client'
import { CAPS, type Order, type OrderHistoryEntry } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { OrderStatusBadge } from '../../components/StatusBadge'
import { Skeleton } from '../../components/ui/feedback'
import { Avatar, Button, Card, Panel } from '../../components/ui/primitives'
import { cn } from '../../lib/cn'
import { formatDate, formatDateTime, formatMoney } from '../../lib/format'
import { useOrder, useOrderHistory } from './hooks'
import { LIFECYCLE_STEPS } from './lifecycle'
import { OrderStatusActions } from './OrderStatusActions'

export function OrderDetailPage() {
  const id = Number(useParams().id)
  const order = useOrder(id)
  const { can } = useAuth()
  const navigate = useNavigate()

  if (order.isPending) return <DetailSkeleton />
  if (order.isError) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorPanel error={toApiError(order.error)} title="Could not load this order" />
      </div>
    )
  }
  const data = order.data

  return (
    <div className="space-y-6">
      <BackLink />
      <Card className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <Avatar name={data.customer.name} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-mono text-xl font-semibold text-slate-800">{data.order_number}</h1>
                <OrderStatusBadge status={data.status} />
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {data.customer.name} · {data.customer.email}
              </p>
              <p className="text-xs text-slate-400">
                Ordered {formatDate(data.order_date)} by {data.created_by.full_name}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.is_editable && can(CAPS.ORDER_EDIT) && (
              <Button variant="secondary" onClick={() => navigate(`/orders/${data.id}/edit`)}>
                Edit draft
              </Button>
            )}
            <OrderStatusActions order={data} />
          </div>
        </div>
        <div className="mt-6">
          <LifecycleStepper order={data} />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Order items" icon={<Package className="h-4 w-4" />} className="lg:col-span-2">

          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="px-4 py-2">Product</th>
                  <th className="px-4 py-2 text-right">Qty</th>
                  <th className="px-4 py-2 text-right">Unit price</th>
                  <th className="px-4 py-2 text-right">Line total</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900">{item.product_name}</p>
                      <p className="font-mono text-xs text-slate-500">{item.product_sku}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{item.quantity}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(item.unit_price)}</td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatMoney(item.line_total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-100">
                  <td colSpan={3} className="px-4 py-3 text-right font-medium text-slate-600">
                    Total
                  </td>
                  <td className="px-4 py-3 text-right text-base font-semibold tabular-nums text-slate-900">{formatMoney(data.total_amount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">Unit prices are snapshots taken when each line was added.</p>
        </Panel>

        <Panel title="Audit trail" icon={<History className="h-4 w-4" />}>

          <HistoryTimeline orderId={data.id} />
        </Panel>
      </div>
    </div>
  )
}

function BackLink() {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-400">
      <Link to="/" className="hover:text-emerald-600">
        Home
      </Link>
      <span aria-hidden>/</span>
      <Link to="/orders" className="hover:text-emerald-600">
        Orders
      </Link>
      <span aria-hidden>/</span>
      <span className="text-slate-500">Order details</span>
    </nav>
  )
}

function LifecycleStepper({ order }: { order: Order }) {
  if (order.status === 'CANCELLED') {
    return <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-800">This order was cancelled. Any reserved stock has been returned.</div>
  }
  const current = LIFECYCLE_STEPS.indexOf(order.status)
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
      {LIFECYCLE_STEPS.map((step, index) => (
        <li key={step} className="flex flex-col gap-1.5" aria-current={index === current ? 'step' : undefined}>
          <span className={cn('h-1.5 rounded-full', index <= current ? 'bg-emerald-600' : 'bg-slate-200')} />
          <span className={cn('text-xs font-medium', index <= current ? 'text-emerald-700' : 'text-slate-400')}>
            {step.charAt(0) + step.slice(1).toLowerCase()}
          </span>
        </li>
      ))}
    </ol>
  )
}

const ACTION_LABEL: Record<OrderHistoryEntry['action'], string> = {
  created: 'Created',
  updated: 'Draft edited',
  confirmed: 'Confirmed · stock reserved',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

function HistoryTimeline({ orderId }: { orderId: number }) {
  const history = useOrderHistory(orderId)
  if (history.isPending) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    )
  }
  if (history.isError) return <p className="p-4 text-sm text-rose-600">Could not load history.</p>
  return (
    <ol className="space-y-4 p-4">
      {history.data.map((entry) => (
        <li key={entry.id} className="relative border-l-2 border-slate-200 pl-4">
          <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-emerald-500" />
          <p className="text-sm font-medium text-slate-900">{ACTION_LABEL[entry.action]}</p>
          <p className="text-xs text-slate-500">
            {entry.from_status ? `${entry.from_status} → ${entry.to_status}` : entry.to_status}
            {entry.note && ` · ${entry.note}`}
          </p>
          <p className="text-xs text-slate-500">
            {entry.performed_by.full_name} · {formatDateTime(entry.performed_at)}
          </p>
        </li>
      ))}
    </ol>
  )
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading order">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-2 w-full" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-64 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
    </div>
  )
}
