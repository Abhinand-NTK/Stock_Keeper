import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { customersApi, ordersApi, productsApi } from '../../api/endpoints'
import { ROLES, type Customer, type Paginated, type Product } from '../../api/types'
import { makeOrder, renderApp } from '../../test/utils'
import { OrderBuilderPage } from './OrderBuilderPage'

const page = <T,>(results: T[]): Paginated<T> => ({ count: results.length, next: null, previous: null, results })

const bolt: Product = {
  id: 5, name: 'Hex Bolt', sku: 'AB-100', description: '', category: 'Hardware', unit_price: '12.50',
  stock_quantity: 4, reorder_level: 1, is_active: true, is_low_stock: false, created_at: '', updated_at: '',
}
const nut: Product = { ...bolt, id: 9, name: 'Hex Nut', sku: 'AB-200', unit_price: '0.10', stock_quantity: 100 }
const acme: Customer = {
  id: 3, name: 'Acme Corp', email: 'buy@acme.test', phone: '', billing_address: '', is_active: true, created_at: '', updated_at: '',
}

describe('OrderBuilderPage', () => {
  beforeEach(() => {
    vi.spyOn(customersApi, 'list').mockResolvedValue(page([acme]))
    vi.spyOn(productsApi, 'list').mockImplementation(async (params) => {
      const term = String(params.search ?? '').toLowerCase()
      return page([bolt, nut].filter((p) => p.name.toLowerCase().includes(term)))
    })
  })

  async function addProduct(term: string, name: RegExp) {
    const search = screen.getByRole('searchbox', { name: /search products to add/i })
    await userEvent.clear(search)
    await userEvent.type(search, term)
    const results = await screen.findByRole('list', { name: /product results/i })
    await userEvent.click(await within(results).findByRole('button', { name }))
  }

  it('builds an order with live line and order totals', async () => {
    renderApp(<OrderBuilderPage />, { role: ROLES.SALES })

    await addProduct('bolt', /hex bolt/i)
    await addProduct('nut', /hex nut/i)

    const qty = screen.getByRole('textbox', { name: 'Quantity for AB-100' })
    await userEvent.clear(qty)
    await userEvent.type(qty, '3')

    expect(screen.getByTestId('line-total-AB-100')).toHaveTextContent('$37.50')
    expect(screen.getByTestId('line-total-AB-200')).toHaveTextContent('$0.10')
    expect(screen.getByTestId('order-total')).toHaveTextContent('$37.60')

    // Adding the same product again bumps its quantity instead of a new line.
    await addProduct('nut', /hex nut/i)
    expect(screen.getByRole('textbox', { name: 'Quantity for AB-200' })).toHaveValue('2')
    expect(screen.getByTestId('order-total')).toHaveTextContent('$37.70')
  })

  it('warns when the quantity exceeds stock on hand', async () => {
    renderApp(<OrderBuilderPage />, { role: ROLES.SALES })
    await addProduct('bolt', /hex bolt/i)
    const qty = screen.getByRole('textbox', { name: 'Quantity for AB-100' })
    await userEvent.clear(qty)
    await userEvent.type(qty, '9')
    expect(screen.getByText(/only 4 in stock/i)).toBeInTheDocument()
  })

  it('validates before submitting and sends only customer + items', async () => {
    const create = vi.spyOn(ordersApi, 'create').mockResolvedValue(makeOrder())
    renderApp(<OrderBuilderPage />, { role: ROLES.SALES })

    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    expect(await screen.findByText('Choose a customer.')).toBeInTheDocument()
    expect(screen.getByText('Add at least one product.')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    await screen.findByRole('option', { name: /acme corp/i })
    await userEvent.selectOptions(screen.getByLabelText('Customer'), '3')
    await addProduct('bolt', /hex bolt/i)
    const qty = screen.getByRole('textbox', { name: 'Quantity for AB-100' })
    await userEvent.clear(qty)
    await userEvent.type(qty, '0')
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    expect(await screen.findByText(/at least 1/i)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    await userEvent.clear(qty)
    await userEvent.type(qty, '2')
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith({ customer: 3, items: [{ product: 5, quantity: 2 }] }))
  })
})
