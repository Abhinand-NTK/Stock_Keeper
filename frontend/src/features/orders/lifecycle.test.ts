import { describe, expect, it } from 'vitest'

import { ROLES, type OrderStatus, type RoleName } from '../../api/types'
import { makeUser } from '../../test/utils'
import { ALLOWED, getActionStates } from './lifecycle'

function states(role: RoleName, status: OrderStatus) {
  const caps = makeUser(role).capabilities
  const result = getActionStates(status, ALLOWED[status], (cap) => caps.includes(cap))
  return Object.fromEntries(result.map((a) => [a.target, a.visible ? (a.enabled ? 'enabled' : 'disabled') : 'hidden']))
}

describe('getActionStates', () => {
  it('admin sees every action, enabled only where the lifecycle allows', () => {
    expect(states(ROLES.ADMIN, 'DRAFT')).toEqual({ CONFIRMED: 'enabled', SHIPPED: 'disabled', DELIVERED: 'disabled', CANCELLED: 'enabled' })
    expect(states(ROLES.ADMIN, 'CONFIRMED')).toEqual({ CONFIRMED: 'disabled', SHIPPED: 'enabled', DELIVERED: 'disabled', CANCELLED: 'enabled' })
    expect(states(ROLES.ADMIN, 'SHIPPED')).toEqual({ CONFIRMED: 'disabled', SHIPPED: 'disabled', DELIVERED: 'enabled', CANCELLED: 'disabled' })
  })

  it.each<OrderStatus>(['DELIVERED', 'CANCELLED'])('%s is terminal: nothing is enabled', (status) => {
    const result = getActionStates(status, ALLOWED[status], () => true)
    expect(result.every((a) => !a.enabled)).toBe(true)
    expect(result[0].reason).toMatch(/final status/)
  })

  it('sales users never see ship/deliver', () => {
    expect(states(ROLES.SALES, 'CONFIRMED')).toEqual({ CONFIRMED: 'disabled', SHIPPED: 'hidden', DELIVERED: 'hidden', CANCELLED: 'enabled' })
  })

  it('inventory managers can only ship', () => {
    expect(states(ROLES.INVENTORY, 'CONFIRMED')).toEqual({ CONFIRMED: 'hidden', SHIPPED: 'enabled', DELIVERED: 'hidden', CANCELLED: 'hidden' })
    expect(states(ROLES.INVENTORY, 'DRAFT').SHIPPED).toBe('disabled')
  })
})
