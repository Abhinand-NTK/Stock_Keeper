import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import { toApiError } from '../../api/client'
import { customersApi, qk } from '../../api/endpoints'
import { CAPS, ORDER_STATUSES } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { Can } from '../../auth/guards'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { SearchInput } from '../../components/SearchInput'
import { OrderStatusBadge } from '../../components/StatusBadge'
import { Pagination, TableSkeleton } from '../../components/ui/feedback'
import { Button, Card, EmptyState, Input, PageHeader, Select } from '../../components/ui/primitives'
import { formatDate, formatMoney } from '../../lib/format'
import { useListParams } from '../../lib/useListParams'
import { useProducts } from '../products/hooks'
import { useOrders } from './hooks'

const PAGE_SIZE = 20
const FILTER_KEYS = ['search', 'status', 'customer', 'product', 'date_from', 'date_to', 'ordering'] as const

export function OrdersPage() {
  const navigate = useNavigate()
  const { can, user } = useAuth()
  const { values, page, setFilter, setPage, reset } = useListParams(FILTER_KEYS)
  const orders = useOrders({ ...values, page, page_size: PAGE_SIZE })
  const hasFilters = Object.values(values).some(Boolean)

  const canSeeCustomers = can(CAPS.CUSTOMER_MANAGE)
  const customerParams = { page_size: 100, ordering: 'name' }
  const customers = useQuery({
    queryKey: qk.customers.list(customerParams),
    queryFn: () => customersApi.list(customerParams),
    enabled: canSeeCustomers,
    staleTime: 60_000,
  })
  const products = useProducts({ page_size: 100, ordering: 'name' })

  return (
    <>
      <PageHeader
        title="Orders"
        description={can(CAPS.ORDER_EDIT) && user?.role === 'Sales User' ? 'Orders you have raised.' : 'All sales orders.'}
        actions={
          <Can cap={CAPS.ORDER_EDIT}>
            <Button onClick={() => navigate('/orders/new')}>New order</Button>
          </Can>
        }
      />
      <Card>
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">
            <SearchInput value={values.search} onChange={(v) => setFilter('search', v)} placeholder="Order no., customer name or email…" label="Search orders" />
          </div>
          <Select aria-label="Status" value={values.status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Any status</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
          {canSeeCustomers ? (
            <Select aria-label="Customer" value={values.customer} onChange={(e) => setFilter('customer', e.target.value)}>
              <option value="">Any customer</option>
              {customers.data?.results.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Select aria-label="Product" value={values.product} onChange={(e) => setFilter('product', e.target.value)}>
            <option value="">Any product</option>
            {products.data?.results.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} · {p.name}
              </option>
            ))}
          </Select>
          <Select aria-label="Sort" value={values.ordering} onChange={(e) => setFilter('ordering', e.target.value)}>
            <option value="">Newest first</option>
            <option value="created_at">Oldest first</option>
            <option value="-total_amount">Highest total</option>
            <option value="total_amount">Lowest total</option>
          </Select>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            From
            <Input type="date" aria-label="From date" value={values.date_from} onChange={(e) => setFilter('date_from', e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            To
            <Input type="date" aria-label="To date" value={values.date_to} onChange={(e) => setFilter('date_to', e.target.value)} />
          </label>
          {hasFilters && (
            <div className="flex items-center">
              <Button variant="ghost" size="sm" onClick={reset}>
                Clear filters
              </Button>
            </div>
          )}
        </div>

        {orders.isPending ? (
          <TableSkeleton columns={6} />
        ) : orders.isError ? (
          <div className="p-4">
            <ErrorPanel error={toApiError(orders.error)} title="Could not load orders" />
          </div>
        ) : orders.data.results.length === 0 ? (
          <EmptyState title="No orders found">{hasFilters ? 'Try different filters.' : null}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="hidden px-4 py-3 md:table-cell">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="hidden px-4 py-3 text-right sm:table-cell">Items</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="hidden px-4 py-3 lg:table-cell">Created by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {orders.data.results.map((order) => (
                  <tr
                    key={order.id}
                    className="cursor-pointer hover:bg-indigo-50/40"
                    onClick={() => navigate(`/orders/${order.id}`)}
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      <a
                        href={`/orders/${order.id}`}
                        onClick={(e) => {
                          e.preventDefault()
                          navigate(`/orders/${order.id}`)
                        }}
                        className="font-mono text-xs font-medium text-indigo-700 hover:underline"
                      >
                        {order.order_number}
                      </a>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{order.customer.name}</p>
                      <p className="text-xs text-slate-500">{order.customer.email}</p>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 md:table-cell">{formatDate(order.order_date)}</td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">{order.item_count}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">{formatMoney(order.total_amount)}</td>
                    <td className="hidden px-4 py-3 lg:table-cell">{order.created_by.full_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {orders.data && <Pagination page={page} pageSize={PAGE_SIZE} count={orders.data.count} onPage={setPage} isFetching={orders.isFetching && !orders.isPending} />}
      </Card>
    </>
  )
}
