export type ProductFormState = Record<'name' | 'sku' | 'category' | 'description' | 'unit_price' | 'stock_quantity' | 'reorder_level', string>
export type ProductErrors = Partial<Record<keyof ProductFormState, string>>

const PRICE_RE = /^\d+(\.\d{1,2})?$/
const WHOLE_RE = /^\d+$/

/** Client-side mirror of the API rules, for instant feedback. The API stays authoritative. */
export function validateProduct(form: ProductFormState, isNew: boolean): ProductErrors {
  const errors: ProductErrors = {}
  if (!form.name.trim()) errors.name = 'Name is required.'
  if (!form.sku.trim()) errors.sku = 'SKU is required.'
  const price = form.unit_price.trim()
  if (!PRICE_RE.test(price)) errors.unit_price = 'Enter a price with at most 2 decimal places.'
  else if (Number(price) <= 0) errors.unit_price = 'Unit price must be greater than zero.'
  if (isNew && !WHOLE_RE.test(form.stock_quantity.trim())) errors.stock_quantity = 'Opening stock must be a whole number ≥ 0.'
  if (!WHOLE_RE.test(form.reorder_level.trim())) errors.reorder_level = 'Reorder level must be a whole number ≥ 0.'
  return errors
}
