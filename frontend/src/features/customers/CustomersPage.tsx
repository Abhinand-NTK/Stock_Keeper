import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Pencil, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'

import { toApiError } from '../../api/client'
import { customersApi, qk } from '../../api/endpoints'
import type { Customer } from '../../api/types'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { ActiveBadge } from '../../components/StatusBadge'
import { DataTable, type Column } from '../../components/ui/DataTable'
import { FilterPanel, type FilterField } from '../../components/ui/FilterPanel'
import { Avatar, IconAction, PageHeader, PanelAction } from '../../components/ui/primitives'
import { formatDate } from '../../lib/format'
import { useListParams } from '../../lib/useListParams'
import { CustomerFormModal } from './CustomerFormModal'

const FILTER_KEYS = ['search', 'is_active'] as const

const FIELDS: FilterField[] = [
  { type: 'text', key: 'search', label: 'Name, email or phone', placeholder: 'e.g. Acme', wide: true },
  { type: 'select', key: 'is_active', label: 'Status', placeholder: 'All customers', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
]

export function CustomersPage() {
  const list = useListParams(FILTER_KEYS)
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)
  const customers = useQuery({
    queryKey: qk.customers.list(list.query),
    queryFn: () => customersApi.list(list.query),
    placeholderData: keepPreviousData,
  })

  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: 'Customer',
      sortKey: 'name',
      render: (c) => (
        <div className="flex items-center gap-3">
          <Avatar name={c.name} size="sm" />
          <span className="font-medium text-slate-800">{c.name}</span>
        </div>
      ),
    },
    { key: 'email', header: 'Email', sortKey: 'email', render: (c) => c.email },
    { key: 'phone', header: 'Phone', hideBelow: 'md', render: (c) => c.phone || <span className="text-slate-300">—</span> },
    { key: 'status', header: 'Status', render: (c) => <ActiveBadge active={c.is_active} /> },
    { key: 'since', header: 'Since', sortKey: 'created_at', hideBelow: 'lg', render: (c) => formatDate(c.created_at) },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <IconAction label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
          <Pencil className="h-4 w-4" />
        </IconAction>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader title="Customers" description="Accounts you can raise orders for." />

      <FilterPanel
        title="Customer directory"
        icon={<Users className="h-4 w-4" />}
        fields={FIELDS}
        values={list.values}
        onApply={list.setFilters}
        onClear={list.reset}
        actions={
          <PanelAction primary icon={<UserPlus className="h-4 w-4" />} onClick={() => setEditing('new')}>
            New customer
          </PanelAction>
        }
      />

      <DataTable
        aria-label="Customers"
        title="Customer list"
        icon={<Users className="h-4 w-4" />}
        columns={columns}
        rows={customers.data?.results}
        rowKey={(c) => c.id}
        isLoading={customers.isPending}
        isFetching={customers.isFetching && !customers.isPending}
        error={customers.isError ? <ErrorPanel error={toApiError(customers.error)} title="Could not load customers" /> : undefined}
        emptyTitle="No customers found"
        ordering={list.ordering}
        onOrderingChange={list.setOrdering}
        pagination={{ page: list.page, pageSize: list.pageSize, count: customers.data?.count ?? 0, onPage: list.setPage, onPageSize: list.setPageSize }}
      />

      {editing && <CustomerFormModal customer={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
