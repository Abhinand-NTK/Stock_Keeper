import { useState } from 'react'

import { CAPS, type Product } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { Can } from '../../auth/guards'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { SearchInput } from '../../components/SearchInput'
import { ActiveBadge, StockBadge } from '../../components/StatusBadge'
import { useToast } from '../../components/toastContext'
import { Pagination, TableSkeleton } from '../../components/ui/feedback'
import { Button, Card, EmptyState, PageHeader, Select } from '../../components/ui/primitives'
import { toApiError } from '../../api/client'
import { formatMoney } from '../../lib/format'
import { useListParams } from '../../lib/useListParams'
import { useCategories, useProducts, useSetProductActive } from './hooks'
import { ProductFormModal } from './ProductFormModal'
import { StockAdjustModal } from './StockAdjustModal'

const PAGE_SIZE = 20
const FILTER_KEYS = ['search', 'category', 'is_active', 'low_stock', 'ordering'] as const

type Dialog = { kind: 'create' } | { kind: 'edit'; product: Product } | { kind: 'adjust'; product: Product } | null

export function ProductsPage() {
  const { can } = useAuth()
  const toast = useToast()
  const { values, page, setFilter, setPage, reset } = useListParams(FILTER_KEYS)
  const [dialog, setDialog] = useState<Dialog>(null)

  const products = useProducts({ ...values, page, page_size: PAGE_SIZE })
  const categories = useCategories()
  const setActive = useSetProductActive()

  const canManage = can(CAPS.PRODUCT_MANAGE)
  const canAdjust = can(CAPS.STOCK_ADJUST)
  const hasFilters = Object.values(values).some(Boolean)

  function toggleActive(product: Product) {
    setActive.mutate(
      { id: product.id, active: !product.is_active },
      {
        onSuccess: (p) => toast.success(`${p.sku} ${p.is_active ? 'activated' : 'deactivated'}`),
        onError: (error) => toast.error(error),
      },
    )
  }

  return (
    <>
      <PageHeader
        title="Products"
        description="Catalogue, prices and stock levels."
        actions={
          <Can cap={CAPS.PRODUCT_MANAGE}>
            <Button onClick={() => setDialog({ kind: 'create' })}>New product</Button>
          </Can>
        }
      />

      <Card>
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <SearchInput value={values.search} onChange={(v) => setFilter('search', v)} placeholder="Search name or SKU…" label="Search products" />
          </div>
          <Select aria-label="Category" value={values.category} onChange={(e) => setFilter('category', e.target.value)}>
            <option value="">All categories</option>
            {categories.data?.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          {/* Sales users only ever see active products, so the filter is moot for them. */}
          {canManage || canAdjust ? (
            <Select aria-label="Status" value={values.is_active} onChange={(e) => setFilter('is_active', e.target.value)}>
              <option value="">Active and inactive</option>
              <option value="true">Active only</option>
              <option value="false">Inactive only</option>
            </Select>
          ) : (
            <div />
          )}
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="rounded border-slate-300"
                checked={values.low_stock === 'true'}
                onChange={(e) => setFilter('low_stock', e.target.checked ? 'true' : '')}
              />
              Low stock
            </label>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={reset}>
                Clear
              </Button>
            )}
          </div>
        </div>

        {products.isPending ? (
          <TableSkeleton columns={6} />
        ) : products.isError ? (
          <div className="p-4">
            <ErrorPanel error={toApiError(products.error)} title="Could not load products" />
          </div>
        ) : products.data.results.length === 0 ? (
          <EmptyState title="No products found">{hasFilters ? 'Try different filters.' : 'Create the first product to get started.'}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Unit price</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="hidden px-4 py-3 text-right md:table-cell">Reorder at</th>
                  <th className="px-4 py-3">Status</th>
                  {(canManage || canAdjust) && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {products.data.results.map((product) => (
                  <tr key={product.id} className={product.is_active ? '' : 'bg-slate-50/60 text-slate-500'}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{product.sku}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{product.name}</p>
                      {product.category && <p className="text-xs text-slate-500">{product.category}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatMoney(product.unit_price)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <StockBadge quantity={product.stock_quantity} reorderLevel={product.reorder_level} />
                    </td>
                    <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">{product.reorder_level}</td>
                    <td className="px-4 py-3">
                      <ActiveBadge active={product.is_active} />
                    </td>
                    {(canManage || canAdjust) && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          {canAdjust && (
                            <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'adjust', product })}>
                              Adjust stock
                            </Button>
                          )}
                          {canManage && (
                            <>
                              <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'edit', product })}>
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant={product.is_active ? 'ghost' : 'secondary'}
                                className={product.is_active ? 'text-rose-600' : ''}
                                onClick={() => toggleActive(product)}
                              >
                                {product.is_active ? 'Deactivate' : 'Activate'}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {products.data && (
          <Pagination page={page} pageSize={PAGE_SIZE} count={products.data.count} onPage={setPage} isFetching={products.isFetching && !products.isPending} />
        )}
      </Card>

      {dialog?.kind === 'create' && <ProductFormModal onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <ProductFormModal product={dialog.product} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'adjust' && <StockAdjustModal product={dialog.product} onClose={() => setDialog(null)} />}
    </>
  )
}
