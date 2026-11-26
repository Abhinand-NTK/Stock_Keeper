import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { ordersApi, qk } from '../../api/endpoints'
import { CAPS, type OrderStatus } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { OrderStatusBadge, StockBadge } from '../../components/StatusBadge'
import { Skeleton } from '../../components/ui/feedback'
import { Card, EmptyState, PageHeader } from '../../components/ui/primitives'
import { useLowStock } from '../products/hooks'

const TILES: OrderStatus[] = ['DRAFT', 'CONFIRMED', 'SHIPPED', 'DELIVERED']

const ROLE_HINT: Record<string, string> = {
  Admin: 'You have full access: catalogue, customers, orders and stock.',
  'Sales User': 'Raise draft orders for customers and confirm them when ready.',
  'Inventory Manager': 'Keep stock accurate and ship confirmed orders.',
}

export function DashboardPage() {
  const { user, can } = useAuth()

  // One cheap count query per status (page_size=1, only `count` is used).
  const counts = useQueries({
    queries: TILES.map((status) => {
      const params = { status, page_size: 1 }
      return { queryKey: qk.orders.list(params), queryFn: () => ordersApi.list(params) }
    }),
  })
  const lowStock = useLowStock(can(CAPS.PRODUCT_VIEW))

  return (
    <>
      <PageHeader title={`Welcome, ${user?.full_name ?? ''}`} description={user?.role ? ROLE_HINT[user.role] : undefined} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TILES.map((status, index) => (
          <Link key={status} to={`/orders?status=${status}`}>
            <Card className="p-4 transition-shadow hover:shadow-md">
              <OrderStatusBadge status={status} />
              <div className="mt-3 text-2xl font-semibold tabular-nums text-slate-900">
                {counts[index].isPending ? <Skeleton className="h-8 w-12" /> : (counts[index].data?.count ?? '–')}
              </div>
              <p className="text-xs text-slate-500">orders</p>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="mt-6">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Low stock</h2>
          <Link to="/products?low_stock=true" className="text-xs text-indigo-600 hover:underline">
            View all
          </Link>
        </div>
        {lowStock.isPending ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : !lowStock.data || lowStock.data.results.length === 0 ? (
          <EmptyState title="All products are above their reorder level" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {lowStock.data.results.map((p) => (
              <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span>
                  <span className="font-medium text-slate-900">{p.name}</span> <span className="font-mono text-xs text-slate-500">{p.sku}</span>
                </span>
                <span className="flex items-center gap-3 text-xs text-slate-500">
                  reorder at {p.reorder_level}
                  <StockBadge quantity={p.stock_quantity} reorderLevel={p.reorder_level} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
