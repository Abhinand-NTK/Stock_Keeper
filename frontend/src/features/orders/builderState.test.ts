import { describe, expect, it } from 'vitest'

import type { Product } from '../../api/types'
import { makeOrder } from '../../test/utils'
import { builderReducer, computeTotals, emptyBuilder, hasErrors, validateBuilder } from './builderState'

const product = (id: number, price: string, stock = 10): Product => ({
  id,
  name: `P${id}`,
  sku: `SKU-${id}`,
  description: '',
  category: '',
  unit_price: price,
  stock_quantity: stock,
  reorder_level: 0,
  is_active: true,
  is_low_stock: false,
  created_at: '',
  updated_at: '',
})

describe('builderReducer', () => {
  it('adds products, merging duplicates into one line', () => {
    let state = builderReducer(emptyBuilder, { type: 'addProduct', product: product(1, '2.50') })
    state = builderReducer(state, { type: 'addProduct', product: product(1, '2.50') })
    state = builderReducer(state, { type: 'addProduct', product: product(2, '1.00') })
    expect(state.lines.map((l) => [l.productId, l.quantity])).toEqual([
      [1, '2'],
      [2, '1'],
    ])
  })

  it('updates quantity and removes lines', () => {
    let state = builderReducer(emptyBuilder, { type: 'addProduct', product: product(1, '2.50') })
    state = builderReducer(state, { type: 'setQuantity', productId: 1, quantity: '7' })
    expect(state.lines[0].quantity).toBe('7')
    state = builderReducer(state, { type: 'remove', productId: 1 })
    expect(state.lines).toEqual([])
  })

  it('loads an existing order keeping its price snapshots', () => {
    const state = builderReducer(emptyBuilder, { type: 'load', order: makeOrder() })
    expect(state.customerId).toBe(3)
    expect(state.lines[0]).toMatchObject({ productId: 5, unitPrice: '12.50', quantity: '3' })
  })
})

describe('validation and totals', () => {
  it('requires customer, at least one line and whole quantities >= 1', () => {
    expect(validateBuilder(emptyBuilder)).toMatchObject({ customer: 'Choose a customer.', lines: 'Add at least one product.' })
    let state = builderReducer({ customerId: 1, lines: [] }, { type: 'addProduct', product: product(1, '1.00') })
    for (const bad of ['0', '-1', '1.5', '', 'abc']) {
      const errors = validateBuilder(builderReducer(state, { type: 'setQuantity', productId: 1, quantity: bad }))
      expect(errors.quantities[1]).toBeDefined()
    }
    state = builderReducer(state, { type: 'setQuantity', productId: 1, quantity: '3' })
    expect(hasErrors(validateBuilder(state))).toBe(false)
  })

  it('computes live totals, treating invalid quantities as zero', () => {
    let state = builderReducer(emptyBuilder, { type: 'addProduct', product: product(1, '12.50') })
    state = builderReducer(state, { type: 'addProduct', product: product(2, '3.99') })
    state = builderReducer(state, { type: 'setQuantity', productId: 1, quantity: '3' })
    expect(computeTotals(state.lines)).toEqual({ lineTotals: ['37.50', '3.99'], total: '41.49' })
    state = builderReducer(state, { type: 'setQuantity', productId: 2, quantity: '' })
    expect(computeTotals(state.lines).total).toBe('37.50')
  })
})
