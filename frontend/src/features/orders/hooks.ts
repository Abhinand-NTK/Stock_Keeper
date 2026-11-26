import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ordersApi, qk, type Params } from '../../api/endpoints'
import type { Order, OrderInput, TransitionTarget } from '../../api/types'
import { ALLOWED } from './lifecycle'

export function useOrders(params: Params) {
  return useQuery({
    queryKey: qk.orders.list(params),
    queryFn: () => ordersApi.list(params),
    placeholderData: keepPreviousData,
  })
}

export function useOrder(id: number) {
  return useQuery({ queryKey: qk.orders.detail(id), queryFn: () => ordersApi.get(id), enabled: Number.isFinite(id) })
}

export function useOrderHistory(id: number) {
  return useQuery({ queryKey: qk.orders.history(id), queryFn: () => ordersApi.history(id), enabled: Number.isFinite(id) })
}

export function useSaveOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: OrderInput }) => (id ? ordersApi.update(id, data) : ordersApi.create(data)),
    onSuccess: (order) => {
      queryClient.setQueryData(qk.orders.detail(order.id), order)
      queryClient.invalidateQueries({ queryKey: qk.orders.all })
      queryClient.invalidateQueries({ queryKey: qk.dashboard })
    },
  })
}

/**
 * Lifecycle transition with an optimistic update: the status badge and the
 * enabled buttons switch immediately; on error the previous order is restored
 * and the caller shows the server's message (e.g. insufficient stock details).
 */
export function useOrderTransition(orderId: number) {
  const queryClient = useQueryClient()
  const key = qk.orders.detail(orderId)
  return useMutation({
    mutationFn: (target: TransitionTarget) => ordersApi.transition(orderId, target),
    onMutate: async (target) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<Order>(key)
      if (previous) {
        queryClient.setQueryData<Order>(key, {
          ...previous,
          status: target,
          allowed_transitions: ALLOWED[target],
          is_editable: false,
        })
      }
      return { previous }
    },
    onError: (_error, _target, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous)
    },
    onSuccess: (order) => queryClient.setQueryData(key, order),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: qk.orders.all })
      // Confirm/cancel move stock, so cached product lists are stale too.
      queryClient.invalidateQueries({ queryKey: qk.products.all })
      queryClient.invalidateQueries({ queryKey: qk.dashboard })
    },
  })
}
