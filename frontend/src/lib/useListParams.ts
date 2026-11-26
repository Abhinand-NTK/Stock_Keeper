import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * List filters stored in the URL query string, so filtered/paginated views
 * survive reloads and can be shared. Changing any filter resets to page 1.
 */
export function useListParams<K extends string>(keys: readonly K[]) {
  const [searchParams, setSearchParams] = useSearchParams()

  const values = useMemo(() => {
    const out = {} as Record<K, string>
    for (const key of keys) out[key] = searchParams.get(key) ?? ''
    return out
  }, [searchParams, keys]) // pass `keys` as a module-level constant

  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1)

  const setFilter = useCallback(
    (key: K, value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value) next.set(key, value)
          else next.delete(key)
          next.delete('page')
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const setPage = useCallback(
    (value: number) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        if (value > 1) next.set('page', String(value))
        else next.delete('page')
        return next
      })
    },
    [setSearchParams],
  )

  const reset = useCallback(() => setSearchParams(new URLSearchParams(), { replace: true }), [setSearchParams])

  return { values, page, setFilter, setPage, reset }
}
