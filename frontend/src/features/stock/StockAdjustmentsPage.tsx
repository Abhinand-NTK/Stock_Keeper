import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ClipboardList } from 'lucide-react'

import { toApiError } from '../../api/client'
import { adjustmentsApi, qk } from '../../api/endpoints'
import type { StockAdjustment } from '../../api/types'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { FilterPanel, type FilterField } from '../../components/ui/FilterPanel'
import { PageHeader } from '../../components/ui/primitives'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/format'
import { useListParams } from '../../lib/useListParams'

const FILTER_KEYS = ['search', 'date_from', 'date_to'] as const

const FIELDS: FilterField[] = [
  { type: 'text', key: 'search', label: 'SKU, product or reason', placeholder: 'e.g. damaged', wide: true },
  { type: 'date', key: 'date_from', label: 'Date from' },
  { type: 'date', key: 'date_to', label: 'Date to' },
]

const COLUMNS: Column<StockAdjustment>[] = [
  { key: 'when', header: 'When', sortKey: 'changed_at', render: (a) => <span className="whitespace-nowrap text-slate-500">{formatDateTime(a.changed_at)}</span> },
  {
    key: 'product',
    header: 'Product',
    render: (a) => (
      <div>
        <p className="font-medium text-slate-800">{a.product_name}</p>
        <p className="font-mono text-xs text-slate-400">{a.product_sku}</p>
      </div>
    ),
  },
  { key: 'before', header: 'Before', align: 'right', render: (a) => <span className="tabular-nums">{a.previous_quantity}</span> },
  {
    key: 'change',
    header: 'Change',
    align: 'right',
    render: (a) => (
      <span
        className={cn(
          'inline-flex min-w-12 justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
          a.change_quantity > 0 ? 'bg-teal-50 text-teal-700' : 'bg-rose-50 text-rose-700',
        )}
      >
        {a.change_quantity > 0 ? `+${a.change_quantity}` : a.change_quantity}
      </span>
    ),
  },
  { key: 'after', header: 'After', align: 'right', render: (a) => <span className="font-semibold tabular-nums text-slate-800">{a.new_quantity}</span> },
  { key: 'reason', header: 'Reason', render: (a) => a.reason },
  { key: 'by', header: 'By', hideBelow: 'md', render: (a) => a.changed_by.full_name },
]

export function StockAdjustmentsPage() {
  const list = useListParams(FILTER_KEYS)
  const ledger = useQuery({
    queryKey: qk.adjustments.list(list.query),
    queryFn: () => adjustmentsApi.list(list.query),
    placeholderData: keepPreviousData,
  })

  return (
    <div className="space-y-4">
      <PageHeader title="Stock ledger" description="Append-only record of every manual stock change." />
      <FilterPanel
        title="Stock adjustments"
        icon={<ClipboardList className="h-4 w-4" />}
        fields={FIELDS}
        values={list.values}
        onApply={list.setFilters}
        onClear={list.reset}
      />
      <DataTable
        aria-label="Stock adjustments"
        title="Adjustment history"
        icon={<ClipboardList className="h-4 w-4" />}
        columns={COLUMNS}
        rows={ledger.data?.results}
        rowKey={(a) => a.id}
        isLoading={ledger.isPending}
        isFetching={ledger.isFetching && !ledger.isPending}
        error={ledger.isError ? <ErrorPanel error={toApiError(ledger.error)} title="Could not load the ledger" /> : undefined}
        emptyTitle="No adjustments recorded"
        ordering={list.ordering}
        onOrderingChange={list.setOrdering}
        pagination={{ page: list.page, pageSize: list.pageSize, count: ledger.data?.count ?? 0, onPage: list.setPage, onPageSize: list.setPageSize }}
      />
    </div>
  )
}
