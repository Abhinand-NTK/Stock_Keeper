import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

import { cn } from '../../lib/cn'
import { PAGE_SIZE_OPTIONS, pageCount, pageList, rangeOf } from '../../lib/pagination'


// ---------------------------------------------------------------------------
// Skeletons
// ---------------------------------------------------------------------------

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded bg-slate-200', className)} aria-hidden />
}

export function TableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="divide-y divide-slate-100" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-4 px-4 py-3.5">
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} className={cn('h-4', c === 0 ? 'w-1/4' : 'flex-1')} />
          ))}
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export interface PaginationProps {
  page: number
  pageSize: number
  count: number
  onPage: (page: number) => void
  /** Omit to hide the rows-per-page selector. */
  onPageSize?: (size: number) => void
}

export function Pagination({ page, pageSize, count, onPage, onPageSize }: PaginationProps) {
  const total = pageCount(count, pageSize)
  const { from, to } = rangeOf(page, pageSize, count)
  const navBtn =
    'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35'

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-4 text-slate-500">
        <span>
          {count === 0 ? (
            'No entries'
          ) : (
            <>
              Showing <b className="font-semibold text-slate-700">{from}</b> to <b className="font-semibold text-slate-700">{to}</b> of{' '}
              <b className="font-semibold text-slate-700">{count}</b> entries
            </>
          )}
        </span>
        {onPageSize && (
          <label className="flex items-center gap-2">
            Rows per page
            <select
              value={pageSize}
              onChange={(e) => onPageSize(Number(e.target.value))}
              className="h-8 rounded-lg border-0 bg-slate-50 pl-2 pr-7 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-emerald-500"
              aria-label="Rows per page"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <nav className="flex items-center gap-1" aria-label="Pagination">
        <button type="button" className={cn(navBtn, 'text-slate-500 hover:bg-slate-100')} disabled={page <= 1} onClick={() => onPage(1)} aria-label="First page">
          <ChevronsLeft className="h-4 w-4" />
        </button>
        <button type="button" className={cn(navBtn, 'text-slate-500 hover:bg-slate-100')} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </button>
        {pageList(page, total).map((item, i) =>
          item === 'gap' ? (
            <span key={`gap-${i}`} className="px-1 text-slate-400" aria-hidden>
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPage(item)}
              aria-current={item === page ? 'page' : undefined}
              aria-label={`Page ${item}`}
              className={cn(
                navBtn,
                item === page ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-glow' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700',
              )}
            >
              {item}
            </button>
          ),
        )}
        <button type="button" className={cn(navBtn, 'text-slate-500 hover:bg-slate-100')} disabled={page >= total} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </button>
        <button type="button" className={cn(navBtn, 'text-slate-500 hover:bg-slate-100')} disabled={page >= total} onClick={() => onPage(total)} aria-label="Last page">
          <ChevronsRight className="h-4 w-4" />
        </button>
      </nav>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Modal (native <dialog> gives focus trapping and Esc handling for free)
// ---------------------------------------------------------------------------

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      // jsdom has no showModal(); fall back to the open attribute in tests.
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open])

  if (!open) return null
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      aria-labelledby="modal-title"
      className={cn(
        'm-auto w-[calc(100%-2rem)] rounded-xl bg-white p-0 shadow-xl backdrop:bg-slate-900/40',
        wide ? 'max-w-3xl' : 'max-w-lg',
      )}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 id="modal-title" className="text-base font-semibold text-slate-900">
          {title}
        </h2>
        <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close">
          ✕
        </button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
      {footer && <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">{footer}</div>}
    </dialog>
  )
}
