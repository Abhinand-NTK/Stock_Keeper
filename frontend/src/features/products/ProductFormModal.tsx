import { useState, type FormEvent } from 'react'

import { toApiError } from '../../api/client'
import type { Product, ProductInput } from '../../api/types'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { useToast } from '../../components/toastContext'
import { Modal } from '../../components/ui/feedback'
import { Button, Field, Input, TextArea } from '../../components/ui/primitives'
import { useSaveProduct } from './hooks'
import { validateProduct, type ProductErrors as Errors, type ProductFormState as FormState } from './productValidation'

function initialState(product?: Product): FormState {
  return {
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category: product?.category ?? '',
    description: product?.description ?? '',
    unit_price: product?.unit_price ?? '',
    stock_quantity: String(product?.stock_quantity ?? 0),
    reorder_level: String(product?.reorder_level ?? 0),
  }
}

export function ProductFormModal({ product, onClose }: { product?: Product; onClose: () => void }) {
  const isNew = !product
  const [form, setForm] = useState<FormState>(() => initialState(product))
  const [errors, setErrors] = useState<Errors>({})
  const save = useSaveProduct()
  const toast = useToast()
  const serverError = save.error ? toApiError(save.error) : null
  const serverFieldErrors = serverError?.fieldErrors ?? {}

  const set = (key: keyof FormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const found = validateProduct(form, isNew)
    setErrors(found)
    if (Object.keys(found).length) return
    const data: ProductInput = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      category: form.category.trim(),
      description: form.description,
      unit_price: form.unit_price.trim(),
      reorder_level: Number(form.reorder_level),
      ...(isNew ? { stock_quantity: Number(form.stock_quantity) } : {}),
    }
    save.mutate(
      { id: product?.id, data },
      {
        onSuccess: (saved) => {
          toast.success(isNew ? `Product ${saved.sku} created` : `Product ${saved.sku} updated`)
          onClose()
        },
      },
    )
  }

  const err = (key: keyof FormState) => errors[key] ?? serverFieldErrors[key]?.join(' ')

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'New product' : `Edit ${product.sku}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" loading={save.isPending}>
            {isNew ? 'Create product' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {serverError && !Object.keys(serverFieldErrors).length && (
          <div className="sm:col-span-2">
            <ErrorPanel error={serverError} />
          </div>
        )}
        <div className="sm:col-span-2">
          <Field label="Name" htmlFor="p-name" error={err('name')}>
            <Input id="p-name" value={form.name} onChange={set('name')} invalid={!!err('name')} />
          </Field>
        </div>
        <Field label="SKU" htmlFor="p-sku" error={err('sku')} hint="Unique, case-insensitive">
          <Input id="p-sku" value={form.sku} onChange={set('sku')} invalid={!!err('sku')} className="font-mono" />
        </Field>
        <Field label="Category" htmlFor="p-category" error={err('category')}>
          <Input id="p-category" value={form.category} onChange={set('category')} />
        </Field>
        <Field label="Unit price" htmlFor="p-price" error={err('unit_price')}>
          <Input id="p-price" inputMode="decimal" value={form.unit_price} onChange={set('unit_price')} invalid={!!err('unit_price')} placeholder="0.00" />
        </Field>
        <Field label="Reorder level" htmlFor="p-reorder" error={err('reorder_level')}>
          <Input id="p-reorder" inputMode="numeric" value={form.reorder_level} onChange={set('reorder_level')} invalid={!!err('reorder_level')} />
        </Field>
        {isNew ? (
          <Field label="Opening stock" htmlFor="p-stock" error={err('stock_quantity')} hint="Recorded in the stock ledger">
            <Input id="p-stock" inputMode="numeric" value={form.stock_quantity} onChange={set('stock_quantity')} invalid={!!err('stock_quantity')} />
          </Field>
        ) : (
          <Field label="Stock on hand" hint="Change stock with “Adjust stock”">
            <Input value={form.stock_quantity} disabled readOnly />
          </Field>
        )}
        <div className="sm:col-span-2">
          <Field label="Description" htmlFor="p-desc">
            <TextArea id="p-desc" value={form.description} onChange={set('description')} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
