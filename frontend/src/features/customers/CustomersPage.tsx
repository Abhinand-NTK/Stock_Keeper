import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { toApiError } from '../../api/client'
import { customersApi, qk } from '../../api/endpoints'
import type { Customer, CustomerInput } from '../../api/types'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { SearchInput } from '../../components/SearchInput'
import { ActiveBadge } from '../../components/StatusBadge'
import { useToast } from '../../components/toastContext'
import { Modal, Pagination, TableSkeleton } from '../../components/ui/feedback'
import { Button, Card, EmptyState, Field, Input, PageHeader, Select, TextArea } from '../../components/ui/primitives'
import { formatDate } from '../../lib/format'
import { useListParams } from '../../lib/useListParams'

const PAGE_SIZE = 20
const FILTER_KEYS = ['search', 'is_active'] as const
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function CustomersPage() {
  const { values, page, setFilter, setPage } = useListParams(FILTER_KEYS)
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)
  const params = { ...values, page, page_size: PAGE_SIZE }
  const customers = useQuery({
    queryKey: qk.customers.list(params),
    queryFn: () => customersApi.list(params),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader title="Customers" description="Accounts you can raise orders for." actions={<Button onClick={() => setEditing('new')}>New customer</Button>} />
      <Card>
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <SearchInput value={values.search} onChange={(v) => setFilter('search', v)} placeholder="Search name, email or phone…" label="Search customers" />
          </div>
          <Select aria-label="Status" value={values.is_active} onChange={(e) => setFilter('is_active', e.target.value)}>
            <option value="">All customers</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </Select>
        </div>
        {customers.isPending ? (
          <TableSkeleton columns={5} />
        ) : customers.isError ? (
          <div className="p-4">
            <ErrorPanel error={toApiError(customers.error)} title="Could not load customers" />
          </div>
        ) : customers.data.results.length === 0 ? (
          <EmptyState title="No customers found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="hidden px-4 py-3 md:table-cell">Phone</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="hidden px-4 py-3 lg:table-cell">Since</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {customers.data.results.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                    <td className="px-4 py-3">{c.email}</td>
                    <td className="hidden px-4 py-3 md:table-cell">{c.phone || '—'}</td>
                    <td className="px-4 py-3">
                      <ActiveBadge active={c.is_active} />
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">{formatDate(c.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="secondary" onClick={() => setEditing(c)}>
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {customers.data && <Pagination page={page} pageSize={PAGE_SIZE} count={customers.data.count} onPage={setPage} isFetching={customers.isFetching} />}
      </Card>
      {editing && <CustomerFormModal customer={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function CustomerFormModal({ customer, onClose }: { customer?: Customer; onClose: () => void }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [form, setForm] = useState<CustomerInput>({
    name: customer?.name ?? '',
    email: customer?.email ?? '',
    phone: customer?.phone ?? '',
    billing_address: customer?.billing_address ?? '',
    is_active: customer?.is_active ?? true,
  })
  const [errors, setErrors] = useState<Partial<Record<keyof CustomerInput, string>>>({})

  const save = useMutation({
    mutationFn: (data: CustomerInput) => (customer ? customersApi.update(customer.id, data) : customersApi.create(data)),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: qk.customers.all })
      toast.success(customer ? `${saved.name} updated` : `${saved.name} added`)
      onClose()
    },
  })
  const serverError = save.error ? toApiError(save.error) : null
  const fieldErrors = serverError?.fieldErrors ?? {}

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const found: typeof errors = {}
    if (!form.name.trim()) found.name = 'Name is required.'
    if (!EMAIL_RE.test(form.email.trim())) found.email = 'Enter a valid email address.'
    setErrors(found)
    if (Object.keys(found).length) return
    save.mutate({ ...form, name: form.name.trim(), email: form.email.trim() })
  }

  const err = (key: keyof CustomerInput) => errors[key] ?? fieldErrors[key]?.join(' ')

  return (
    <Modal
      open
      onClose={onClose}
      title={customer ? `Edit ${customer.name}` : 'New customer'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="customer-form" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {serverError && !Object.keys(fieldErrors).length && <ErrorPanel error={serverError} />}
        <Field label="Name" htmlFor="c-name" error={err('name')}>
          <Input id="c-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} invalid={!!err('name')} />
        </Field>
        <Field label="Email" htmlFor="c-email" error={err('email')} hint="Unique, case-insensitive">
          <Input id="c-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} invalid={!!err('email')} />
        </Field>
        <Field label="Phone" htmlFor="c-phone">
          <Input id="c-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </Field>
        <Field label="Billing address" htmlFor="c-address">
          <TextArea id="c-address" value={form.billing_address} onChange={(e) => setForm({ ...form, billing_address: e.target.value })} />
        </Field>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="rounded border-slate-300" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
          Active (inactive customers cannot be used for new orders)
        </label>
      </form>
    </Modal>
  )
}
