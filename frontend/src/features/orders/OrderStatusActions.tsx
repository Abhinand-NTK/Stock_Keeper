import { useState } from 'react'

import type { Order, TransitionTarget } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { useToast } from '../../components/toastContext'
import { Modal } from '../../components/ui/feedback'
import { Button } from '../../components/ui/primitives'
import { useOrderTransition } from './hooks'
import { getActionStates, type ActionState } from './lifecycle'

export function OrderStatusActions({ order }: { order: Order }) {
  const { can } = useAuth()
  const toast = useToast()
  const transition = useOrderTransition(order.id)
  const [confirming, setConfirming] = useState<ActionState | null>(null)

  const actions = getActionStates(order.status, order.allowed_transitions, can).filter((a) => a.visible)
  if (actions.length === 0) return null

  function run(target: TransitionTarget) {
    setConfirming(null)
    transition.mutate(target, {
      onSuccess: (updated) => toast.success(`${updated.order_number} is now ${updated.status.toLowerCase()}`),
      onError: (error) => toast.error(error),
    })
  }

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Order status actions">
      {actions.map((action) => {
        const pending = transition.isPending && transition.variables === action.target
        return (
          <Button
            key={action.target}
            variant={action.variant}
            disabled={!action.enabled || transition.isPending}
            loading={pending}
            title={action.reason}
            onClick={() => (action.confirm ? setConfirming(action) : run(action.target))}
          >
            {pending ? action.pendingLabel : action.label}
          </Button>
        )
      })}

      {confirming && (
        <Modal
          open
          onClose={() => setConfirming(null)}
          title={`${confirming.label}?`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirming(null)}>
                Keep order
              </Button>
              <Button variant={confirming.variant} onClick={() => run(confirming.target)}>
                {confirming.label}
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-600">{confirming.confirm}</p>
        </Modal>
      )}
    </div>
  )
}
