import { cn } from '../../lib/cn'
import { BrandLogo } from './BrandLogo'

type Variant = 'inline' | 'block' | 'overlay' | 'page'

const CRATE_DELAYS = ['0ms', '140ms', '280ms']

/** Three stock crates hopping in turn - the app's single loading indicator. */
function Crates({ size }: { size: 'sm' | 'md' | 'lg' }) {
  const dims = { sm: 'h-2 w-2 rounded-[3px]', md: 'h-3.5 w-3.5 rounded-[5px]', lg: 'h-5 w-5 rounded-md' }[size]
  return (
    <span className="inline-flex items-end gap-1.5" aria-hidden>
      {CRATE_DELAYS.map((delay, i) => (
        <span
          key={delay}
          className={cn(
            'animate-crate shadow-sm',
            dims,
            i === 0 && 'bg-emerald-600',
            i === 1 && 'bg-gradient-to-br from-emerald-500 to-teal-400',
            i === 2 && 'bg-teal-400',
          )}
          style={{ animationDelay: delay }}
        />
      ))}
    </span>
  )
}

/**
 * Loading indicator, one component for every situation:
 * - `inline`:  small, inside buttons or text
 * - `block`:   centred in a section (lists, cards, lazy-loaded pages)
 * - `overlay`: over existing content while it refreshes (parent must be `relative`)
 * - `page`:    full screen (session check on start-up)
 */
export function Loader({ variant = 'block', label = 'Loading…', className }: { variant?: Variant; label?: string; className?: string }) {
  if (variant === 'inline') {
    return (
      <span role="status" aria-label={label} className={cn('inline-flex items-center', className)}>
        <Crates size="sm" />
      </span>
    )
  }

  const body = (
    <div className="flex flex-col items-center gap-3">
      <Crates size={variant === 'page' ? 'lg' : 'md'} />
      <span className="text-xs font-medium tracking-wide text-slate-500">{label}</span>
    </div>
  )

  if (variant === 'overlay') {
    return (
      <div role="status" aria-label={label} className={cn('absolute inset-0 z-10 flex items-start justify-center bg-white/65 pt-16 backdrop-blur-[1px]', className)}>
        {body}
      </div>
    )
  }

  if (variant === 'page') {
    return (
      <div role="status" aria-label={label} className={cn('flex min-h-screen items-center justify-center bg-canvas', className)}>
        <div className="flex flex-col items-center gap-5">
          <BrandLogo size={52} className="drop-shadow-lg" />
          {body}
        </div>
      </div>
    )
  }

  return (
    <div role="status" aria-label={label} className={cn('flex items-center justify-center py-16', className)}>
      {body}
    </div>
  )
}

/** Thin animated bar shown at the top of the app while any API call is in flight. */
export function ProgressBar({ active }: { active: boolean }) {
  return (
    <div className={cn('pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden transition-opacity', active ? 'opacity-100' : 'opacity-0')} aria-hidden>
      <div className="animate-progress h-full w-2/5 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-400 to-teal-300" />
    </div>
  )
}
