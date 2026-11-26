import { useQuery } from '@tanstack/react-query'
import { Eye, Pencil, PlusCircle, ShoppingCart } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { toApiError } from '../../api/client'
import { customersApi, qk } from '../../api/endpoints'
import { CAPS, ORDER_STATUSES, ROLES, type OrderSummary } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { OrderStatusBadge } from '../../components/StatusBadge'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { FilterPanel, type FilterField } from '../../components/ui/FilterPanel'
import { Avatar, IconAction, PageHeader, PanelAction } from '../../components/ui/primitives'
import { formatDate, formatMoney } from '../../lib/format'
import { statusLabel } from '../../lib/orderStatus'
import { useListParams } from '../../lib/useListParams'
import { useProducts } from '../products/hooks'
import { useOrders } from './hooks'

const FILTER_KEYS = ['search', 'status', 'customer', 'product', 'date_from', 'date_to'] as const
const LOOKUP_PARAMS = { page_size: 100, ordering: 'name' }

export function OrdersPage() {
  const navigate = useNavigate()
  const { can, user } = useAuth()
  const list = useListParams(FILTER_KEYS)
  const orders = useOrders(list.query)

  const canSeeCustomers = can(CAPS.CUSTOMER_MANAGE)
  const canEdit = can(CAPS.ORDER_EDIT)
  const customers = useQuery({
    queryKey: qk.customers.list(LOOKUP_PARAMS),
    queryFn: () => customersApi.list(LOOKUP_PARAMS),
    enabled: canSeeCustomers,
    staleTime: 60_000,
  })
  const products = useProducts(LOOKUP_PARAMS)

  const fields: FilterField[] = [
    { type: 'text', key: 'search', label: 'Order no., customer name or email', placeholder: 'e.g. ORD-2026-000012', wide: true },
    { type: 'select', key: 'status', label: 'Status', placeholder: 'Any status', options: ORDER_STATUSES.map((s) => ({ value: s, label: statusLabel(s) })) },
    ...(canSeeCustomers
      ? [{ type: 'select' as const, key: 'customer', label: 'Customer', placeholder: 'Any customer', options: (customers.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name })) }]
      : []),
    { type: 'select', key: 'product', label: 'Product', placeholder: 'Any product', options: (products.data?.results ?? []).map((p) => ({ value: String(p.id), label: `${p.sku} · ${p.name}` })) },
    { type: 'date', key: 'date_from', label: 'Date from' },
    { type: 'date', key: 'date_to', label: 'Date to' },
  ]

  const columns: Column<OrderSummary>[] = [
    {
      key: 'actions',
      header: '',
      render: (o) => (
        <div className="flex gap-1.5">
          <IconAction label={`View ${o.order_number}`} tone="slate" onClick={() => navigate(`/orders/${o.id}`)}>
            <Eye className="h-4 w-4" />
          </IconAction>
          {canEdit && (
            <IconAction label={`Edit ${o.order_number}`} tone="emerald" disabled={o.status !== 'DRAFT'} onClick={() => navigate(`/orders/${o.id}/edit`)}>
              <Pencil className="h-4 w-4" />
            </IconAction>
          )}
        </div>
      ),
    },
    { key: 'status', header: 'Status', sortKey: 'status', render: (o) => <OrderStatusBadge status={o.status} /> },
    {
      key: 'number',
      header: 'Order no.',
      sortKey: 'order_number',
      render: (o) => <span className="font-mono text-xs font-semibold text-emerald-700">{o.order_number}</span>,
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (o) => (
        <div className="flex items-center gap-3">
          <Avatar name={o.customer.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-800">{o.customer.name}</p>
            <p className="truncate text-xs text-slate-400">{o.customer.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'date', header: 'Date', sortKey: 'order_date', hideBelow: 'md', render: (o) => <span className="whitespace-nowrap">{formatDate(o.order_date)}</span> },
    { key: 'items', header: 'Items', align: 'right', hideBelow: 'sm', render: (o) => <span className="tabular-nums">{o.item_count}</span> },
    { key: 'total', header: 'Total', sortKey: 'total_amount', align: 'right', render: (o) => <span className="font-semibold tabular-nums text-slate-800">{formatMoney(o.total_amount)}</span> },
    { key: 'by', header: 'Created by', hideBelow: 'lg', render: (o) => o.created_by.full_name },
  ]

  return (
    <div className="space-y-4">
      <PageHeader title="Orders" description={user?.role === ROLES.SALES ? 'Orders you have raised.' : 'All sales orders.'} />

      <FilterPanel
        title="Sales orders"
        icon={<ShoppingCart className="h-4 w-4" />}
        fields={fields}
        values={list.values}
        onApply={list.setFilters}
        onClear={list.reset}
        actions={
          canEdit && (
            <PanelAction primary icon={<PlusCircle className="h-4 w-4" />} onClick={() => navigate('/orders/new')}>
              New order
            </PanelAction>
          )
        }
      />

      <DataTable
        aria-label="Orders"
        title="Order list"
        icon={<ShoppingCart className="h-4 w-4" />}
        columns={columns}
        rows={orders.data?.results}
        rowKey={(o) => o.id}
        isLoading={orders.isPending}
        isFetching={orders.isFetching && !orders.isPending}
        error={orders.isError ? <ErrorPanel error={toApiError(orders.error)} title="Could not load orders" /> : undefined}
        emptyTitle="No orders found"
        emptyHint="Try different filters."
        ordering={list.ordering}
        onOrderingChange={list.setOrdering}
        onRowClick={(o) => navigate(`/orders/${o.id}`)}
        pagination={{ page: list.page, pageSize: list.pageSize, count: orders.data?.count ?? 0, onPage: list.setPage, onPageSize: list.setPageSize }}
      />
    </div>
  )
}
