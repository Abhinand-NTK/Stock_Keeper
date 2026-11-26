import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { productsApi, qk, type Params } from '../../api/endpoints'
import type { Paginated, Product, ProductInput } from '../../api/types'

export function useProducts(params: Params, enabled = true) {
  return useQuery({
    queryKey: qk.products.list(params),
    queryFn: () => productsApi.list(params),
    placeholderData: keepPreviousData, // keep the table visible while paging
    enabled,
  })
}

export function useCategories() {
  return useQuery({ queryKey: qk.products.categories, queryFn: productsApi.categories, staleTime: 5 * 60_000 })
}

export function useLowStock(enabled = true) {
  return useQuery({ queryKey: qk.products.lowStock, queryFn: productsApi.lowStock, enabled })
}

export function useSaveProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ProductInput }) =>
      id ? productsApi.update(id, data) : productsApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.products.all }),
  })
}

/**
 * Activate / deactivate with an optimistic update: the badge flips at once in
 * every cached product list and is rolled back if the server refuses.
 */
export function useSetProductActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      active ? productsApi.activate(id) : productsApi.deactivate(id),
    onMutate: async ({ id, active }) => {
      await queryClient.cancelQueries({ queryKey: ['products', 'list'] })
      const snapshot = queryClient.getQueriesData<Paginated<Product>>({ queryKey: ['products', 'list'] })
      queryClient.setQueriesData<Paginated<Product>>({ queryKey: ['products', 'list'] }, (page) =>
        page ? { ...page, results: page.results.map((p) => (p.id === id ? { ...p, is_active: active } : p)) } : page,
      )
      return { snapshot }
    },
    onError: (_error, _vars, context) => {
      context?.snapshot.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.products.all }),
  })
}

export function useAdjustStock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, change, reason }: { id: number; change: number; reason: string }) =>
      productsApi.adjustStock(id, change, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.products.all })
      queryClient.invalidateQueries({ queryKey: qk.adjustments.all })
      queryClient.invalidateQueries({ queryKey: qk.dashboard })
    },
  })
}
