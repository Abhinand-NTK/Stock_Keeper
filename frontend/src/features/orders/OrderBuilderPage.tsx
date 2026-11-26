import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useReducer, useState, type FormEvent } from 'react'
import { ListPlus, Receipt, UserRound } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { toApiError } from '../../api/client'
import { customersApi, qk } from '../../api/endpoints'
import type { Order, Product } from '../../api/types'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { SearchInput } from '../../components/SearchInput'
import { useToast } from '../../components/toastContext'
import { Skeleton } from '../../components/ui/feedback'
import { Button, Field, Input, PageHeader, Panel, Select } from '../../components/ui/primitives'
import { formatMoney } from '../../lib/format'
import { useProducts } from '../products/hooks'
import {
  builderReducer,
  computeTotals,
  emptyBuilder,
  hasErrors,
  parseQuantity,
  validateBuilder,
  type BuilderErrors,
  type BuilderState,
} from './builderState'
import { useOrder, useSaveOrder } from './hooks'

/** Create a new draft (`/orders/new`) or edit an existing one (`/orders/:id/edit`). */
export function OrderBuilderPage() {
  const params = useParams()
  const orderId = params.id ? Number(params.id) : undefined
  const existing = useOrder(orderId ?? NaN)

  if (orderId === undefined) return <OrderBuilderForm />
  if (existing.isPending) return <Skeleton className="h-96 w-full" />
  if (existing.isError) return <ErrorPanel error={toApiError(existing.error)} title="Could not load this order" />
  if (!existing.data.is_editable) {
    return (
      <div className="space-y-3">
        <ErrorPanel error={toApiError(new Error(`${existing.data.order_number} is ${existing.data.status} and can no longer be edited.`))} />
        <Link to={`/orders/${orderId}`} className="text-sm text-emerald-600 hover:underline">
          Back to order
        </Link>
      </div>
    )
  }
  // Keyed so the form state is initialised once from the loaded order.
  return <OrderBuilderForm key={existing.data.id} order={existing.data} />
}

const NO_ERRORS: BuilderErrors = { quantities: {} }

function initBuilder(order?: Order): BuilderState {
  return order ? builderReducer(emptyBuilder, { type: 'load', order }) : emptyBuilder
}

function OrderBuilderForm({ order }: { order?: Order }) {
  const isEdit = order !== undefined
  const orderId = order?.id
  const navigate = useNavigate()
  const toast = useToast()
  const save = useSaveOrder()
  const [state, dispatch] = useReducer(builderReducer, order, initBuilder)
  const [submitted, setSubmitted] = useState(false)

  // Errors are derived: shown (and kept live) once the user has tried to submit.
  const errors = submitted ? validateBuilder(state) : NO_ERRORS
  const { lineTotals, total } = computeTotals(state.lines)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (hasErrors(validateBuilder(state))) return
    save.mutate(
      {
        id: orderId,
        data: {
          customer: state.customerId!,
          items: state.lines.map((l) => ({ product: l.productId, quantity: parseQuantity(l.quantity)! })),
        },
      },
      {
        onSuccess: (saved) => {
          toast.success(isEdit ? `${saved.order_number} updated` : `Draft ${saved.order_number} created`)
          navigate(`/orders/${saved.id}`)
        },
        onError: (error) => toast.error(error),
      },
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <PageHeader
        crumbs={[{ label: 'Orders', to: '/orders' }]}
        title={isEdit ? `Edit ${order?.order_number ?? 'order'}` : 'New order'}
        description="Orders start as drafts. Stock is reserved only when the order is confirmed."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate(isEdit ? `/orders/${orderId}` : '/orders')}>
              Discard
            </Button>
            <Button type="submit" loading={save.isPending}>
              {isEdit ? 'Save draft' : 'Create draft'}
            </Button>
          </>
        }
      />

      {save.error && (
        <div className="mb-4">
          <ErrorPanel error={toApiError(save.error)} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel title="Customer" icon={<UserRound className="h-4 w-4" />} bodyClassName="p-5">
            <CustomerPicker
              value={state.customerId}
              initial={order?.customer}
              error={errors.customer}
              onChange={(customerId) => dispatch({ type: 'setCustomer', customerId })}
            />
          </Panel>

          <Panel title="Order lines" icon={<ListPlus className="h-4 w-4" />}>
            <div className="border-b border-slate-100 p-5">
              <ProductPicker onPick={(product) => dispatch({ type: 'addProduct', product })} />
            </div>
            {state.lines.length === 0 ? (
              <p className={errors.lines ? 'p-6 text-center text-sm text-rose-600' : 'p-6 text-center text-sm text-slate-500'}>
                {errors.lines ?? 'No items yet. Search for a product above to add it.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table" aria-label="Order lines">
                  <thead>
                    <tr>
                      <th className="px-4 py-2">Product</th>
                      <th className="w-28 px-4 py-2">Qty</th>
                      <th className="px-4 py-2 text-right">Unit price</th>
                      <th className="px-4 py-2 text-right">Line total</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {state.lines.map((line, index) => {
                      const qty = parseQuantity(line.quantity)
                      const overStock = qty !== null && line.available !== undefined && qty > line.available
                      const qtyError = errors.quantities[line.productId]
                      return (
                        <tr key={line.productId} className="align-top">
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-slate-900">{line.name}</p>
                            <p className="font-mono text-xs text-slate-500">{line.sku}</p>
                            {overStock && <p className="mt-0.5 text-xs text-amber-700">Only {line.available} in stock – confirmation would fail.</p>}
                          </td>
                          <td className="px-4 py-2.5">
                            <Input
                              aria-label={`Quantity for ${line.sku}`}
                              inputMode="numeric"
                              value={line.quantity}
                              invalid={!!qtyError}
                              onChange={(e) => dispatch({ type: 'setQuantity', productId: line.productId, quantity: e.target.value })}
                            />
                            {qtyError && <p className="mt-1 text-xs text-rose-600">{qtyError}</p>}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{formatMoney(line.unitPrice)}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums" data-testid={`line-total-${line.sku}`}>
                            {formatMoney(lineTotals[index])}
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <Button size="sm" variant="ghost" aria-label={`Remove ${line.sku}`} onClick={() => dispatch({ type: 'remove', productId: line.productId })}>
                              ✕
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <Panel title="Summary" icon={<Receipt className="h-4 w-4" />} className="h-fit lg:sticky lg:top-24" bodyClassName="p-5">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Lines</dt>
              <dd className="tabular-nums">{state.lines.length}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Units</dt>
              <dd className="tabular-nums">{state.lines.reduce((sum, l) => sum + (parseQuantity(l.quantity) ?? 0), 0)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums" data-testid="order-total">
                {formatMoney(total)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            Estimated with the prices shown. The server snapshots each product's price when the line is saved and calculates the final total.
          </p>
        </Panel>
      </div>
    </form>
  )
}

function CustomerPicker({
  value,
  initial,
  error,
  onChange,
}: {
  value: number | null
  initial?: { id: number; name: string; email: string }
  error?: string
  onChange: (id: number | null) => void
}) {
  const [search, setSearch] = useState('')
  const params = { search, is_active: true, page_size: 50, ordering: 'name' }
  const customers = useQuery({
    queryKey: qk.customers.list(params),
    queryFn: () => customersApi.list(params),
    placeholderData: keepPreviousData,
  })
  const options = customers.data?.results ?? []
  const includeInitial = initial && !options.some((c) => c.id === initial.id)

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Find customer">
        <SearchInput value={search} onChange={setSearch} placeholder="Name or email…" label="Search customers" />
      </Field>
      <Field label="Customer" htmlFor="order-customer" error={error}>
        <Select id="order-customer" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{customers.isPending ? 'Loading…' : 'Select a customer'}</option>
          {includeInitial && (
            <option value={initial.id}>
              {initial.name} ({initial.email})
            </option>
          )}
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.email})
            </option>
          ))}
        </Select>
      </Field>
    </div>
  )
}

function ProductPicker({ onPick }: { onPick: (product: Product) => void }) {
  const [search, setSearch] = useState('')
  const products = useProducts({ search, is_active: true, page_size: 8, ordering: 'name' }, search.length > 0)

  return (
    <div>
      <Field label="Add product">
        <SearchInput value={search} onChange={setSearch} placeholder="Search active products by name or SKU…" label="Search products to add" />
      </Field>
      {search && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-md ring-1 ring-slate-200" aria-label="Product results">
          {products.isFetching && !products.data && <li className="px-3 py-2 text-sm text-slate-500">Searching…</li>}
          {products.data?.results.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No active products match.</li>}
          {products.data?.results.map((product) => (
            <li key={product.id}>
              <button
                type="button"
                onClick={() => onPick(product)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-emerald-50"
              >
                <span>
                  <span className="font-medium text-slate-900">{product.name}</span>{' '}
                  <span className="font-mono text-xs text-slate-500">{product.sku}</span>
                </span>
                <span className="whitespace-nowrap text-xs text-slate-500">
                  {formatMoney(product.unit_price)} · {product.stock_quantity} in stock
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
