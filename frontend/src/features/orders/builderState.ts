import type { Order, Product } from '../../api/types'
import { lineTotal, orderTotal } from '../../lib/money'

/** One editable line in the order builder. */
export interface BuilderLine {
  productId: number
  sku: string
  name: string
  /** Price snapshot shown to the user: the stored price for existing lines, current price for new ones. */
  unitPrice: string
  /** Raw input text so the user can clear the field while typing. */
  quantity: string
  /** Stock on hand when the product was picked (informational). */
  available?: number
}

export interface BuilderState {
  customerId: number | null
  lines: BuilderLine[]
}

export type BuilderAction =
  | { type: 'setCustomer'; customerId: number | null }
  | { type: 'addProduct'; product: Product }
  | { type: 'setQuantity'; productId: number; quantity: string }
  | { type: 'remove'; productId: number }
  | { type: 'load'; order: Order }

export const emptyBuilder: BuilderState = { customerId: null, lines: [] }

export function builderReducer(state: BuilderState, action: BuilderAction): BuilderState {
  switch (action.type) {
    case 'setCustomer':
      return { ...state, customerId: action.customerId }
    case 'addProduct': {
      const { product } = action
      const existing = state.lines.find((l) => l.productId === product.id)
      if (existing) {
        // A product may appear only once per order: bump the quantity instead.
        const next = String((parseQuantity(existing.quantity) ?? 0) + 1)
        return { ...state, lines: state.lines.map((l) => (l.productId === product.id ? { ...l, quantity: next } : l)) }
      }
      return {
        ...state,
        lines: [
          ...state.lines,
          {
            productId: product.id,
            sku: product.sku,
            name: product.name,
            unitPrice: product.unit_price,
            quantity: '1',
            available: product.stock_quantity,
          },
        ],
      }
    }
    case 'setQuantity':
      return { ...state, lines: state.lines.map((l) => (l.productId === action.productId ? { ...l, quantity: action.quantity } : l)) }
    case 'remove':
      return { ...state, lines: state.lines.filter((l) => l.productId !== action.productId) }
    case 'load':
      return {
        customerId: action.order.customer.id,
        lines: action.order.items.map((item) => ({
          productId: item.product,
          sku: item.product_sku,
          name: item.product_name,
          unitPrice: item.unit_price,
          quantity: String(item.quantity),
        })),
      }
  }
}

/** Whole number ≥ 1, or null when invalid. */
export function parseQuantity(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null
  const n = Number(text)
  return n >= 1 ? n : null
}

export interface BuilderErrors {
  customer?: string
  lines?: string
  quantities: Record<number, string>
}

export function validateBuilder(state: BuilderState): BuilderErrors {
  const errors: BuilderErrors = { quantities: {} }
  if (!state.customerId) errors.customer = 'Choose a customer.'
  if (state.lines.length === 0) errors.lines = 'Add at least one product.'
  for (const line of state.lines) {
    if (parseQuantity(line.quantity) === null) errors.quantities[line.productId] = 'Quantity must be a whole number of at least 1.'
  }
  return errors
}

export function hasErrors(errors: BuilderErrors): boolean {
  return Boolean(errors.customer || errors.lines || Object.keys(errors.quantities).length)
}

/** Live line totals and order total; invalid quantities count as zero. */
export function computeTotals(lines: BuilderLine[]) {
  const priced = lines.map((l) => ({ unitPrice: l.unitPrice, quantity: parseQuantity(l.quantity) ?? 0 }))
  return {
    lineTotals: priced.map((l) => lineTotal(l.unitPrice, l.quantity)),
    total: orderTotal(priced),
  }
}
