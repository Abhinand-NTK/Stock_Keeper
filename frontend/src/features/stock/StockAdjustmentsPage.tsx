import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { toApiError } from '../../api/client'
import { adjustmentsApi, qk } from '../../api/endpoints'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { SearchInput } from '../../components/SearchInput'
import { Pagination, TableSkeleton } from '../../components/ui/feedback'
import { Card, EmptyState, Input, PageHeader } from '../../components/ui/primitives'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/format'
import { useListParams } from '../../lib/useListParams'

const PAGE_SIZE = 25
const FILTER_KEYS = ['search', 'date_from', 'date_to'] as const

export function StockAdjustmentsPage() {
  const { values, page, setFilter, setPage } = useListParams(FILTER_KEYS)
  const params = { ...values, page, page_size: PAGE_SIZE }
  const ledger = useQuery({
    queryKey: qk.adjustments.list(params),
    queryFn: () => adjustmentsApi.list(params),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader title="Stock ledger" description="Append-only record of every manual stock change." />
      <Card>
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <SearchInput value={values.search} onChange={(v) => setFilter('search', v)} placeholder="SKU, product or reason…" label="Search ledger" />
          </div>
          <Input type="date" aria-label="From date" value={values.date_from} onChange={(e) => setFilter('date_from', e.target.value)} />
          <Input type="date" aria-label="To date" value={values.date_to} onChange={(e) => setFilter('date_to', e.target.value)} />
        </div>
        {ledger.isPending ? (
          <TableSkeleton columns={6} />
        ) : ledger.isError ? (
          <div className="p-4">
            <ErrorPanel error={toApiError(ledger.error)} title="Could not load the ledger" />
          </div>
        ) : ledger.data.results.length === 0 ? (
          <EmptyState title="No adjustments recorded" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Before</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-right">After</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="hidden px-4 py-3 md:table-cell">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {ledger.data.results.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDateTime(a.changed_at)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{a.product_name}</p>
                      <p className="font-mono text-xs text-slate-500">{a.product_sku}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{a.previous_quantity}</td>
                    <td className={cn('px-4 py-3 text-right font-semibold tabular-nums', a.change_quantity > 0 ? 'text-emerald-700' : 'text-rose-700')}>
                      {a.change_quantity > 0 ? `+${a.change_quantity}` : a.change_quantity}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{a.new_quantity}</td>
                    <td className="px-4 py-3">{a.reason}</td>
                    <td className="hidden px-4 py-3 md:table-cell">{a.changed_by.full_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {ledger.data && <Pagination page={page} pageSize={PAGE_SIZE} count={ledger.data.count} onPage={setPage} isFetching={ledger.isFetching} />}
      </Card>
    </>
  )
}
