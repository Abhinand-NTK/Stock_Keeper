import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { toApiError } from '../../api/client'
import { CAPS } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { OrderStatusBadge, StockBadge } from '../../components/StatusBadge'
import { Skeleton } from '../../components/ui/feedback'
import { Avatar, Card, CardHeader, EmptyState, PageHeader } from '../../components/ui/primitives'
import { cn } from '../../lib/cn'
import { formatDate, formatMoney } from '../../lib/format'
import { STATUS_COLOR } from '../../lib/orderStatus'
import { ActivityChart, ChartToggle, RingMeter, StatusDonut } from './charts'
import { useDashboard } from './hooks'

const ROLE_HINT: Record<string, string> = {
  Admin: 'Full access to the catalogue, customers, orders and stock.',
  'Sales User': 'Your orders at a glance. Raise drafts and confirm them when ready.',
  'Inventory Manager': 'Keep stock accurate and ship confirmed orders.',
}

export function DashboardPage() {
  const { user, can } = useAuth()
  const dashboard = useDashboard()
  const [activityTable, setActivityTable] = useState(false)
  const data = dashboard.data

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={user?.role ? ROLE_HINT[user.role] : undefined}
        actions={
          can(CAPS.ORDER_EDIT) ? (
            <Link
              to="/orders/new"
              className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-500"
            >
              New order
            </Link>
          ) : undefined
        }
      />

      {dashboard.isError ? (
        <ErrorPanel error={toApiError(dashboard.error)} title="Could not load the dashboard" />
      ) : (
        <>
          {/* KPI tiles */}
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {!data ? (
              Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)
            ) : (
              <>
                <KpiCard
                  value={formatMoney(data.kpis.revenue)}
                  label="Revenue"
                  sub={`Avg ${formatMoney(data.kpis.average_order_value)} per order`}
                  pill={`${data.kpis.revenue_orders} confirmed orders`}
                  pillClass="bg-accent-orange"
                  to="/orders?status=CONFIRMED"
                />
                <KpiCard
                  value={data.kpis.orders_total.toLocaleString()}
                  label="Total orders"
                  sub="Across every status"
                  pill={`${data.kpis.orders_this_week} this week`}
                  pillClass="bg-accent-blue"
                  to="/orders"
                />
                <KpiCard
                  value={data.kpis.open_orders.toLocaleString()}
                  label="Open orders"
                  sub="Drafts and confirmed, not yet shipped"
                  pill="Needs action"
                  pillClass="bg-accent-red"
                  to="/orders?status=DRAFT"
                />
                <KpiCard
                  value={data.kpis.low_stock_count.toLocaleString()}
                  label="Low-stock products"
                  sub="At or below reorder level"
                  pill="View products"
                  pillClass="bg-accent-pink"
                  to="/products?low_stock=true"
                />
              </>
            )}
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Order activity · last 7 days" action={<ChartToggle table={activityTable} onChange={setActivityTable} />} />
              <div className="p-5">{!data ? <Skeleton className="h-56" /> : <ActivityChart daily={data.daily} table={activityTable} />}</div>
            </Card>

            <Card>
              <CardHeader title="Orders by status" />
              <div className="p-5">{!data ? <Skeleton className="h-44" /> : <StatusDonut counts={data.orders_by_status} />}</div>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card>
              <CardHeader title="Fulfilment" />
              <div className="space-y-4 p-5">
                {!data ? (
                  <Skeleton className="h-40" />
                ) : (
                  <>
                    <MeterRow
                      label="Delivered"
                      value={data.orders_by_status.DELIVERED}
                      total={data.orders_by_status.CONFIRMED + data.orders_by_status.SHIPPED + data.orders_by_status.DELIVERED}
                      color={STATUS_COLOR.DELIVERED}
                    />
                    <MeterRow
                      label="Awaiting delivery"
                      value={data.orders_by_status.CONFIRMED + data.orders_by_status.SHIPPED}
                      total={data.orders_by_status.CONFIRMED + data.orders_by_status.SHIPPED + data.orders_by_status.DELIVERED}
                      color={STATUS_COLOR.SHIPPED}
                    />
                  </>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Recent orders"
                action={
                  <Link to="/orders" className="text-xs font-medium text-emerald-600 hover:underline">
                    View all
                  </Link>
                }
              />
              {!data ? (
                <ListSkeleton />
              ) : data.recent_orders.length === 0 ? (
                <EmptyState title="No orders yet" />
              ) : (
                <ul className="divide-y divide-slate-50">
                  {data.recent_orders.map((o) => (
                    <li key={o.id}>
                      <Link to={`/orders/${o.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                        <Avatar name={o.customer} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-800">{o.customer}</span>
                          <span className="font-mono text-xs text-slate-400">{o.order_number}</span>
                        </span>
                        <span className="flex flex-col items-end gap-1">
                          <span className="text-sm font-semibold tabular-nums text-slate-800">{formatMoney(o.total_amount)}</span>
                          <OrderStatusBadge status={o.status} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Low stock"
                action={
                  <Link to="/products?low_stock=true" className="text-xs font-medium text-emerald-600 hover:underline">
                    View all
                  </Link>
                }
              />
              {!data ? (
                <ListSkeleton />
              ) : data.low_stock.length === 0 ? (
                <EmptyState title="Everything is above its reorder level" />
              ) : (
                <ul className="divide-y divide-slate-50">
                  {data.low_stock.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-mono text-[10px] font-semibold text-slate-500">
                        {p.sku.slice(0, 5)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-800">{p.name}</span>
                        <span className="text-xs text-slate-400">Reorder at {p.reorder_level}</span>
                      </span>
                      <StockBadge quantity={p.stock_quantity} reorderLevel={p.reorder_level} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {data && (
            <p className="mt-4 text-right text-xs text-slate-400">
              Activity covers {formatDate(data.daily[0].date)} – {formatDate(data.daily[data.daily.length - 1].date)}
            </p>
          )}
        </>
      )}
    </>
  )
}

function KpiCard({ value, label, sub, pill, pillClass, to }: { value: string; label: string; sub: string; pill: ReactNode; pillClass: string; to: string }) {
  return (
    <Card className="flex flex-col p-5">
      <p className="text-2xl font-semibold tabular-nums text-slate-800">{value}</p>
      <p className="mt-0.5 text-sm text-slate-500">{label}</p>
      <p className="mt-4 text-xs text-slate-400">{sub}</p>
      <Link to={to} className={cn('mt-3 rounded-md px-3 py-1.5 text-center text-xs font-medium text-white transition-opacity hover:opacity-90', pillClass)}>
        {pill}
      </Link>
    </Card>
  )
}

function MeterRow({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl px-4 py-4 ring-1 ring-slate-100">
      <div>
        <p className="text-xs text-slate-400">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-800">{value}</p>
        <p className="text-xs text-slate-400">of {total} confirmed orders</p>
      </div>
      <RingMeter value={value} total={total} color={color} label={label} />
    </div>
  )
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-4 flex-1" />
        </div>
      ))}
    </div>
  )
}
