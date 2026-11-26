import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../api/client'
import { ordersApi, qk } from '../../api/endpoints'
import { ROLES, type Order } from '../../api/types'
import { makeOrder, renderApp } from '../../test/utils'
import { useOrder } from './hooks'
import { OrderStatusActions } from './OrderStatusActions'

/** Reads the order from the query cache so optimistic updates are visible. */
function Harness() {
  const order = useOrder(7)
  if (!order.data) return null
  return (
    <>
      <p data-testid="status">{order.data.status}</p>
      <OrderStatusActions order={order.data} />
    </>
  )
}

function setup(order: Order, role: (typeof ROLES)[keyof typeof ROLES]) {
  return renderApp(<Harness />, { role, queryData: [[qk.orders.detail(7), order]] })
}

describe('OrderStatusActions', () => {
  it('shows only role-permitted actions, enabled per lifecycle (sales, confirmed order)', async () => {
    setup(makeOrder({ status: 'CONFIRMED', allowed_transitions: ['SHIPPED', 'CANCELLED'] }), ROLES.SALES)
    const group = await screen.findByRole('group', { name: /order status actions/i })
    expect(within(group).getByRole('button', { name: 'Confirm' })).toBeDisabled()
    expect(within(group).getByRole('button', { name: 'Cancel order' })).toBeEnabled()
    expect(within(group).queryByRole('button', { name: /shipped/i })).not.toBeInTheDocument()
    expect(within(group).queryByRole('button', { name: /delivered/i })).not.toBeInTheDocument()
  })

  it('inventory manager can ship a confirmed order and nothing else', async () => {
    setup(makeOrder({ status: 'CONFIRMED', allowed_transitions: ['SHIPPED', 'CANCELLED'] }), ROLES.INVENTORY)
    const group = await screen.findByRole('group', { name: /order status actions/i })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Mark shipped'])
  })

  it('updates status optimistically and keeps the server result', async () => {
    let resolve!: (order: Order) => void
    vi.spyOn(ordersApi, 'transition').mockReturnValue(new Promise((r) => (resolve = r)))
    vi.spyOn(ordersApi, 'get').mockResolvedValue(makeOrder({ status: 'CONFIRMED', allowed_transitions: ['SHIPPED', 'CANCELLED'] }))
    setup(makeOrder(), ROLES.ADMIN)

    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    // Before the server answers, the UI already shows the new status.
    expect(screen.getByTestId('status')).toHaveTextContent('CONFIRMED')
    expect(ordersApi.transition).toHaveBeenCalledWith(7, 'CONFIRMED')

    resolve(makeOrder({ status: 'CONFIRMED', allowed_transitions: ['SHIPPED', 'CANCELLED'] }))
    expect(await screen.findByText(/is now confirmed/i)).toBeInTheDocument()
  })

  it('rolls back and shows stock shortage details when confirmation fails', async () => {
    vi.spyOn(ordersApi, 'get').mockResolvedValue(makeOrder())
    vi.spyOn(ordersApi, 'transition').mockRejectedValue(
      new ApiError(409, 'insufficient_stock', 'Not enough stock to confirm the order.', [
        { product: 'AB-100', product_id: 5, name: 'Hex Bolt', requested: 15, available: 10 },
      ]),
    )
    setup(makeOrder(), ROLES.SALES)

    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }))

    const toast = await screen.findByRole('alert')
    expect(toast).toHaveTextContent('Not enough stock to confirm the order.')
    const table = within(toast).getByRole('table', { name: /stock shortages/i })
    const row = within(table).getByText('AB-100').closest('tr')!
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['AB-100Hex Bolt', '15', '10', '5'])
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('DRAFT'))
  })

  it('asks before cancelling', async () => {
    const transition = vi.spyOn(ordersApi, 'transition').mockResolvedValue(makeOrder({ status: 'CANCELLED', allowed_transitions: [] }))
    vi.spyOn(ordersApi, 'get').mockResolvedValue(makeOrder({ status: 'CANCELLED', allowed_transitions: [] }))
    setup(makeOrder(), ROLES.ADMIN)

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel order' }))
    expect(transition).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel order' }))
    expect(transition).toHaveBeenCalledWith(7, 'CANCELLED')
  })
})
