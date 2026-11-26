import { useState, type FormEvent } from 'react'

import { toApiError } from '../../api/client'
import type { Product } from '../../api/types'
import { ErrorPanel } from '../../components/ApiErrorDetails'
import { useToast } from '../../components/toastContext'
import { Modal } from '../../components/ui/feedback'
import { Button, Field, Input } from '../../components/ui/primitives'
import { useAdjustStock } from './hooks'

export function StockAdjustModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const [change, setChange] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<{ change?: string; reason?: string }>({})
  const adjust = useAdjustStock()
  const toast = useToast()

  const parsed = /^[+-]?\d+$/.test(change.trim()) ? Number(change) : NaN
  const preview = Number.isNaN(parsed) ? null : product.stock_quantity + parsed

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const found: typeof errors = {}
    if (Number.isNaN(parsed) || parsed === 0) found.change = 'Enter a non-zero whole number, e.g. 10 or -3.'
    else if (preview !== null && preview < 0) found.change = `Stock cannot go below zero (currently ${product.stock_quantity}).`
    if (!reason.trim()) found.reason = 'A reason is required.'
    setErrors(found)
    if (Object.keys(found).length) return

    adjust.mutate(
      { id: product.id, change: parsed, reason: reason.trim() },
      {
        onSuccess: (entry) => {
          toast.success(`Stock for ${product.sku}: ${entry.previous_quantity} → ${entry.new_quantity}`)
          onClose()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Adjust stock · ${product.sku}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="adjust-form" loading={adjust.isPending}>
            Apply adjustment
          </Button>
        </>
      }
    >
      <form id="adjust-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">
          {product.name} — currently <span className="font-semibold tabular-nums">{product.stock_quantity}</span> in stock.
        </p>
        {adjust.error && <ErrorPanel error={toApiError(adjust.error)} />}
        <Field label="Change (positive adds, negative removes)" htmlFor="adj-change" error={errors.change}>
          <Input id="adj-change" inputMode="numeric" value={change} onChange={(e) => setChange(e.target.value)} placeholder="e.g. 25 or -4" invalid={!!errors.change} />
        </Field>
        {preview !== null && (
          <p className={preview < 0 ? 'text-sm text-rose-600' : 'text-sm text-slate-600'}>
            New stock: <span className="font-semibold tabular-nums">{preview}</span>
          </p>
        )}
        <Field label="Reason" htmlFor="adj-reason" error={errors.reason}>
          <Input id="adj-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Cycle count, damaged goods, supplier delivery…" invalid={!!errors.reason} maxLength={255} />
        </Field>
      </form>
    </Modal>
  )
}
