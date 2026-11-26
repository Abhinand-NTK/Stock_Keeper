import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from './pagination'

/**
 * List state (filters, ordering, page, page size) kept in the URL query
 * string, so a filtered view survives reloads and can be shared.
 * Any filter/ordering/page-size change resets to page 1.
 *
 * Pass `keys` as a module-level constant.
 */
export function useListParams<K extends string>(keys: readonly K[]) {
  const [searchParams, setSearchParams] = useSearchParams()

  const values = useMemo(() => {
    const out = {} as Record<K, string>
    for (const key of keys) out[key] = searchParams.get(key) ?? ''
    return out
  }, [searchParams, keys])

  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1)
  const requestedSize = Number(searchParams.get('page_size'))
  const pageSize = (PAGE_SIZE_OPTIONS as readonly number[]).includes(requestedSize) ? requestedSize : DEFAULT_PAGE_SIZE
  const ordering = searchParams.get('ordering') ?? ''

  const update = useCallback(
    (changes: Record<string, string>, resetPage = true) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value)
            else next.delete(key)
          }
          if (resetPage) next.delete('page')
          return next
        },
        { replace: resetPage },
      )
    },
    [setSearchParams],
  )

  const setFilter = useCallback((key: K, value: string) => update({ [key]: value }), [update])

  /** Apply a whole set of filters at once (the Filter button). */
  const setFilters = useCallback(
    (next: Partial<Record<K, string>>) => update(Object.fromEntries(keys.map((k) => [k, next[k] ?? ''])) as Record<string, string>),
    [update, keys],
  )

  const setPage = useCallback((value: number) => update({ page: value > 1 ? String(value) : '' }, false), [update])
  const setPageSize = useCallback((size: number) => update({ page_size: size === DEFAULT_PAGE_SIZE ? '' : String(size) }), [update])
  const setOrdering = useCallback((value: string) => update({ ordering: value }), [update])

  const reset = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams()
        const size = prev.get('page_size')
        if (size) next.set('page_size', size) // keep the user's page size
        return next
      },
      { replace: true },
    )
  }, [setSearchParams])

  /** Everything the API needs for the list request. */
  const query = useMemo(() => ({ ...values, ordering, page, page_size: pageSize }), [values, ordering, page, pageSize])

  return { values, page, pageSize, ordering, query, setFilter, setFilters, setPage, setPageSize, setOrdering, reset }
}
