export type PageItem = number | 'gap'

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const
export const DEFAULT_PAGE_SIZE = 10

export function pageCount(count: number, pageSize: number): number {
  return Math.max(1, Math.ceil(count / pageSize))
}

/**
 * Page buttons to show: always the first and last page, a window around the
 * current page, and 'gap' where pages are skipped. e.g. 1 … 4 5 6 … 20
 */
export function pageList(current: number, total: number, siblings = 1): PageItem[] {
  if (total <= 5 + siblings * 2) return Array.from({ length: total }, (_, i) => i + 1)
  const start = Math.max(2, current - siblings)
  const end = Math.min(total - 1, current + siblings)
  const items: PageItem[] = [1]
  if (start > 2) items.push('gap')
  for (let p = start; p <= end; p++) items.push(p)
  if (end < total - 1) items.push('gap')
  items.push(total)
  return items
}

/** "Showing 11 to 20 of 53 entries" bounds. */
export function rangeOf(page: number, pageSize: number, count: number): { from: number; to: number } {
  if (count === 0) return { from: 0, to: 0 }
  return { from: (page - 1) * pageSize + 1, to: Math.min(count, page * pageSize) }
}
