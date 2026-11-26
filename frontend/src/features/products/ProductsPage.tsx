import { Package, PackagePlus, Pencil, Power, PowerOff, Warehouse } from 'lucide-react'
import { useState } from 'react'

import { toApiError } from '../../api/client'
import { CAPS, type Product } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { ActiveBadge, StockBadge } from '../../components/StatusBadge'
import { useToast } from '../../components/toastContext'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { FilterPanel, type FilterField } from '../../components/ui/FilterPanel'
import { IconAction, PageHeader, PanelAction } from '../../components/ui/primitives'
import { formatMoney } from '../../lib/format'
import { useListParams } from '../../lib/useListParams'
import { useCategories, useProducts, useSetProductActive } from './hooks'
import { ProductFormModal } from './ProductFormModal'
import { StockAdjustModal } from './StockAdjustModal'

const FILTER_KEYS = ['search', 'category', 'is_active', 'low_stock'] as const

type Dialog = { kind: 'create' } | { kind: 'edit'; product: Product } | { kind: 'adjust'; product: Product } | null

export function ProductsPage() {
  const { can } = useAuth()
  const toast = useToast()
  const list = useListParams(FILTER_KEYS)
  const [dialog, setDialog] = useState<Dialog>(null)

  const products = useProducts(list.query)
  const categories = useCategories()
  const setActive = useSetProductActive()

  const canManage = can(CAPS.PRODUCT_MANAGE)
  const canAdjust = can(CAPS.STOCK_ADJUST)

  function toggleActive(product: Product) {
    setActive.mutate(
      { id: product.id, active: !product.is_active },
      {
        onSuccess: (p) => toast.success(`${p.sku} ${p.is_active ? 'activated' : 'deactivated'}`),
        onError: (error) => toast.error(error),
      },
    )
  }

  const fields: FilterField[] = [
    { type: 'text', key: 'search', label: 'Name or SKU', placeholder: 'e.g. bolt or AB-100' },
    { type: 'select', key: 'category', label: 'Category', placeholder: 'All categories', options: (categories.data ?? []).map((c) => ({ value: c, label: c })) },
    // Sales users only ever see active products, so status is moot for them.
    ...(canManage || canAdjust
      ? [{ type: 'select' as const, key: 'is_active', label: 'Status', placeholder: 'Active and inactive', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] }]
      : []),
    { type: 'toggle', key: 'low_stock', label: 'Low stock only' },
  ]

  const columns: Column<Product>[] = [
    { key: 'sku', header: 'SKU', sortKey: 'sku', render: (p) => <span className="font-mono text-xs font-medium text-slate-600">{p.sku}</span> },
    {
      key: 'name',
      header: 'Product',
      sortKey: 'name',
      render: (p) => (
        <div>
          <p className="font-medium text-slate-800">{p.name}</p>
          {p.category && <p className="text-xs text-slate-400">{p.category}</p>}
        </div>
      ),
    },
    { key: 'price', header: 'Unit price', sortKey: 'unit_price', align: 'right', render: (p) => <span className="tabular-nums">{formatMoney(p.unit_price)}</span> },
    { key: 'stock', header: 'Stock', sortKey: 'stock_quantity', align: 'right', render: (p) => <StockBadge quantity={p.stock_quantity} reorderLevel={p.reorder_level} /> },
    { key: 'reorder', header: 'Reorder at', align: 'right', hideBelow: 'md', render: (p) => <span className="tabular-nums">{p.reorder_level}</span> },
    { key: 'status', header: 'Status', render: (p) => <ActiveBadge active={p.is_active} /> },
  ]
  if (canManage || canAdjust) {
    columns.push({
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div className="flex justify-end gap-1.5">
          {canAdjust && (
            <IconAction label={`Adjust stock for ${p.sku}`} tone="teal" onClick={() => setDialog({ kind: 'adjust', product: p })}>
              <Warehouse className="h-4 w-4" />
            </IconAction>
          )}
          {canManage && (
            <>
              <IconAction label={`Edit ${p.sku}`} tone="emerald" onClick={() => setDialog({ kind: 'edit', product: p })}>
                <Pencil className="h-4 w-4" />
              </IconAction>
              <IconAction label={`${p.is_active ? 'Deactivate' : 'Activate'} ${p.sku}`} tone={p.is_active ? 'rose' : 'teal'} onClick={() => toggleActive(p)}>
                {p.is_active ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
              </IconAction>
            </>
          )}
        </div>
      ),
    })
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Products" description="Catalogue, prices and stock levels." />

      <FilterPanel
        title="Product catalogue"
        icon={<Package className="h-4 w-4" />}
        fields={fields}
        values={list.values}
        onApply={list.setFilters}
        onClear={list.reset}
        actions={
          canManage && (
            <PanelAction primary icon={<PackagePlus className="h-4 w-4" />} onClick={() => setDialog({ kind: 'create' })}>
              New product
            </PanelAction>
          )
        }
      />

      <DataTable
        aria-label="Products"
        title="Products"
        icon={<Package className="h-4 w-4" />}
        columns={columns}
        rows={products.data?.results}
        rowKey={(p) => p.id}
        isLoading={products.isPending}
        isFetching={products.isFetching && !products.isPending}
        error={products.isError ? <ErrorPanel error={toApiError(products.error)} title="Could not load products" /> : undefined}
        emptyTitle="No products found"
        emptyHint="Try different filters, or create a product."
        ordering={list.ordering}
        onOrderingChange={list.setOrdering}
        rowClassName={(p) => (p.is_active ? undefined : 'bg-slate-50/70 text-slate-500')}
        pagination={{ page: list.page, pageSize: list.pageSize, count: products.data?.count ?? 0, onPage: list.setPage, onPageSize: list.setPageSize }}
      />

      {dialog?.kind === 'create' && <ProductFormModal onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <ProductFormModal product={dialog.product} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'adjust' && <StockAdjustModal product={dialog.product} onClose={() => setDialog(null)} />}
    </div>
  )
}
