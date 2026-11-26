import { ArrowDown, ArrowUp, ChevronsUpDown, X } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '../../lib/cn'
import { nextOrdering } from '../../lib/sorting'
import { Pagination, type PaginationProps } from './feedback'
import { Loader } from './Loader'
import { SectionTitle } from './primitives'

export interface Column<T> {
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
  /** API ordering field; makes the header clickable. */
  sortKey?: string
  align?: 'left' | 'right' | 'center'
  /** Hide on narrow screens. */
  hideBelow?: 'sm' | 'md' | 'lg'
  className?: string
}

const HIDE: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
}
const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' }

export interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[] | undefined
  rowKey: (row: T) => string | number
  /** First load: no rows yet. */
  isLoading?: boolean
  /** Background refresh: rows shown with a loader overlay. */
  isFetching?: boolean
  /** Rendered instead of the table when the request failed. */
  error?: ReactNode
  emptyTitle?: string
  emptyHint?: ReactNode
  ordering?: string
  onOrderingChange?: (ordering: string) => void
  onRowClick?: (row: T) => void
  rowClassName?: (row: T) => string | undefined
  pagination?: PaginationProps
  /** Heading row above the table: icon tile, title, record count, sort chip, toolbar. */
  title?: ReactNode
  icon?: ReactNode
  toolbar?: ReactNode
  'aria-label'?: string
}

/**
 * Reusable list table: sortable headers, loading/refresh states, empty and
 * error states, row click, and numbered pagination with rows-per-page.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading,
  isFetching,
  error,
  emptyTitle = 'No records found',
  emptyHint,
  ordering = '',
  onOrderingChange,
  onRowClick,
  rowClassName,
  pagination,
  title,
  icon,
  toolbar,
  ...rest
}: DataTableProps<T>) {
  const sortKey = ordering.replace(/^-/, '')
  const sortedColumn = sortKey ? columns.find((c) => c.sortKey === sortKey) : undefined
  const count = pagination?.count
  const subtitle =
    count === undefined || isLoading ? 'Loading…' : `${count.toLocaleString()} ${count === 1 ? 'record' : 'records'}`

  return (
    <section className="overflow-hidden rounded-xl bg-white shadow-card">
      {(title || toolbar) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <SectionTitle title={title} subtitle={subtitle} icon={icon} />
          <div className="flex flex-wrap items-center gap-2">
            {sortedColumn && onOrderingChange && (
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-emerald-50 pl-2.5 pr-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-100">
                {ordering.startsWith('-') ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />}
                Sorted by {sortedColumn.header}
                <button
                  type="button"
                  onClick={() => onOrderingChange('')}
                  className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-emerald-100"
                  aria-label="Clear sorting"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {toolbar}
          </div>
        </div>
      )}

      {error ? (
        <div className="p-5">{error}</div>
      ) : isLoading || !rows ? (
        <Loader variant="block" label="Loading records…" />
      ) : rows.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-700">{emptyTitle}</p>
          {emptyHint && <div className="mt-1 text-sm text-slate-400">{emptyHint}</div>}
        </div>
      ) : (
        <div className="relative">
          {isFetching && <Loader variant="overlay" label="Refreshing…" />}
          <div className="scroll-thin overflow-x-auto">
            <table className="data-table" aria-label={rest['aria-label']} aria-busy={isFetching || undefined}>
              <thead>
                <tr>
                  {columns.map((col) => {
                    const sorted = col.sortKey && (ordering === col.sortKey ? 'asc' : ordering === `-${col.sortKey}` ? 'desc' : null)
                    return (
                      <th
                        key={col.key}
                        scope="col"
                        aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                        className={cn(ALIGN[col.align ?? 'left'], col.hideBelow && HIDE[col.hideBelow], 'whitespace-nowrap')}
                      >
                        {col.sortKey && onOrderingChange ? (
                          <button
                            type="button"
                            onClick={() => onOrderingChange(nextOrdering(ordering, col.sortKey!))}
                            className={cn(
                              'group inline-flex items-center gap-1.5 uppercase tracking-[0.06em] transition-colors hover:text-emerald-700',
                              sorted && 'text-emerald-700',
                              col.align === 'right' && 'flex-row-reverse',
                            )}
                          >
                            {col.header}
                            {sorted === 'asc' ? (
                              <span className="flex h-4 w-4 items-center justify-center rounded bg-emerald-100 text-emerald-700"><ArrowUp className="h-3 w-3" aria-hidden /></span>
                            ) : sorted === 'desc' ? (
                              <span className="flex h-4 w-4 items-center justify-center rounded bg-emerald-100 text-emerald-700"><ArrowDown className="h-3 w-3" aria-hidden /></span>
                            ) : (
                              <ChevronsUpDown className="h-3.5 w-3.5 text-slate-300 transition-colors group-hover:text-emerald-500" aria-hidden />
                            )}
                          </button>
                        ) : (
                          col.header
                        )}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(onRowClick && 'cursor-pointer', rowClassName?.(row))}
                  >
                    {columns.map((col) => (
                      <td key={col.key} className={cn(ALIGN[col.align ?? 'left'], col.hideBelow && HIDE[col.hideBelow], col.className)}>
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pagination && !error && rows && <Pagination {...pagination} />}
    </section>
  )
}
