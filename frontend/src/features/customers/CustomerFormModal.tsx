import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { toApiError } from '../../api/client'
import { customersApi, qk } from '../../api/endpoints'
import type { Customer, CustomerInput } from '../../api/types'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { useToast } from '../../components/toastContext'
import { Modal } from '../../components/ui/feedback'
import { Button, Field, Input, TextArea } from '../../components/ui/primitives'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function CustomerFormModal({ customer, onClose }: { customer?: Customer; onClose: () => void }) {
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
