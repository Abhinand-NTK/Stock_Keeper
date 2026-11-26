import { CAPS, type Capability, type OrderStatus, type TransitionTarget } from '../../api/types'

/** Mirror of the server state machine; used for optimistic updates only. */
export const ALLOWED: Record<OrderStatus, TransitionTarget[]> = {
  DRAFT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
}

export interface TransitionAction {
  target: TransitionTarget
  label: string
  pendingLabel: string
  cap: Capability
  variant: 'primary' | 'success' | 'danger' | 'secondary'
  confirm?: string
}

export const TRANSITION_ACTIONS: TransitionAction[] = [
  { target: 'CONFIRMED', label: 'Confirm', pendingLabel: 'Confirming…', cap: CAPS.ORDER_CONFIRM, variant: 'primary' },
  { target: 'SHIPPED', label: 'Mark shipped', pendingLabel: 'Shipping…', cap: CAPS.ORDER_SHIP, variant: 'secondary' },
  { target: 'DELIVERED', label: 'Mark delivered', pendingLabel: 'Delivering…', cap: CAPS.ORDER_DELIVER, variant: 'success' },
  {
    target: 'CANCELLED',
    label: 'Cancel order',
    pendingLabel: 'Cancelling…',
    cap: CAPS.ORDER_CANCEL,
    variant: 'danger',
    confirm: 'Cancel this order? Stock reserved by a confirmed order is returned to inventory.',
  },
]

export interface ActionState extends TransitionAction {
  visible: boolean
  enabled: boolean
  reason?: string
}

/**
 * Decide, for each lifecycle button, whether it is shown and enabled.
 * - Hidden when the user's role can never perform it.
 * - Disabled (with a reason) when the order's current status forbids it.
 */
export function getActionStates(
  status: OrderStatus,
  allowed: TransitionTarget[],
  can: (cap: Capability) => boolean,
): ActionState[] {
  return TRANSITION_ACTIONS.map((action) => {
    const visible = can(action.cap)
    const enabled = visible && allowed.includes(action.target)
    let reason: string | undefined
    if (visible && !enabled) {
      reason = allowed.length === 0 ? `${status} is a final status.` : `Not possible while the order is ${status}.`
    }
    return { ...action, visible, enabled, reason }
  })
}

export const LIFECYCLE_STEPS: OrderStatus[] = ['DRAFT', 'CONFIRMED', 'SHIPPED', 'DELIVERED']
