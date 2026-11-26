import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

import { cn } from '../../lib/cn'
import { Loader } from './Loader'

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------

// Gradient fills with a soft coloured shadow; disabled states fade rather than grey out.
const VARIANTS = {
  primary:
    'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-glow hover:from-emerald-500 hover:to-emerald-400 focus-visible:outline-emerald-600',
  secondary: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:ring-emerald-200',
  soft: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
  danger:
    'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-[0_6px_16px_-6px_rgb(244_63_94/0.55)] hover:from-rose-400 hover:to-pink-400 focus-visible:outline-rose-500',
  success:
    'bg-gradient-to-r from-teal-500 to-emerald-400 text-white shadow-[0_6px_16px_-6px_rgb(20_184_166/0.55)] hover:from-teal-400 hover:to-emerald-300 focus-visible:outline-teal-500',
  dark: 'bg-slate-800 text-white hover:bg-slate-700 focus-visible:outline-slate-800',
  ghost: 'text-slate-600 hover:bg-slate-100',
} as const

const SIZES = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-4 text-sm' } as const

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
  size?: keyof typeof SIZES
  loading?: boolean
  /** Optional leading icon (e.g. a lucide icon element). */
  icon?: ReactNode
}

export function Button({ variant = 'primary', size = 'md', loading, disabled, icon, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-all active:scale-[0.98]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:active:scale-100',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader variant="inline" label="Working" /> : icon}
      {children}
    </button>
  )
}

/** Small square icon button for table row actions (edit, view, …). */
export function IconAction({
  label,
  tone = 'emerald',
  onClick,
  children,
  disabled,
}: {
  label: string
  tone?: 'emerald' | 'teal' | 'rose' | 'amber' | 'slate'
  onClick?: () => void
  children: ReactNode
  disabled?: boolean
}) {
  const tones = {
    emerald: 'bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white',
    teal: 'bg-teal-50 text-teal-600 hover:bg-teal-500 hover:text-white',
    rose: 'bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white',
    amber: 'bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white',
    slate: 'bg-slate-100 text-slate-600 hover:bg-slate-700 hover:text-white',
  }
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        onClick?.()
      }}
      className={cn('inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40', tones[tone])}
    >
      {children}
    </button>
  )
}

/** Icon tile + title + optional subtitle; shared by <Panel> and <DataTable> headings. */
export function SectionTitle({ title, subtitle, icon }: { title: ReactNode; subtitle?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {icon && (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-600 ring-1 ring-inset ring-emerald-100">
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold text-slate-800">{title}</h2>
        {subtitle && <p className="truncate text-xs text-slate-400">{subtitle}</p>}
      </div>
    </div>
  )
}

/**
 * Section card with a light header: icon tile, title, subtitle and actions
 * on the right. Used for filter panels, forms and detail sections.
 */
export function Panel({
  title,
  subtitle,
  icon,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title: ReactNode
  subtitle?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('overflow-hidden rounded-xl bg-white shadow-card', className)}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
        <SectionTitle title={title} subtitle={subtitle} icon={icon} />
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

/** Compact header button for <Panel>; `primary` for the section's main action. */
export function PanelAction({
  icon,
  children,
  onClick,
  active,
  primary,
}: {
  icon?: ReactNode
  children: ReactNode
  onClick?: () => void
  active?: boolean
  primary?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all',
        primary
          ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-glow hover:from-emerald-500 hover:to-emerald-400'
          : active
            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
            : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:text-slate-800',
      )}
    >
      {icon}
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Form fields
// ---------------------------------------------------------------------------

const inputClass =
  'block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-200 ' +
  'placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-emerald-500 disabled:bg-slate-50'

interface FieldProps {
  label: string
  error?: string | string[]
  hint?: string
  children: ReactNode
  htmlFor?: string
}

export function Field({ label, error, hint, children, htmlFor }: FieldProps) {
  const message = Array.isArray(error) ? error.join(' ') : error
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </label>
      {children}
      {message ? (
        <p className="text-xs text-rose-600" role="alert">
          {message}
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-400">{hint}</p>
      ) : null}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ className, invalid, ...rest }, ref) {
    return <input ref={ref} className={cn(inputClass, invalid && 'ring-rose-400', className)} aria-invalid={invalid || undefined} {...rest} />
  },
)

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(inputClass, 'pr-8', className)} {...rest} />
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputClass, className)} rows={3} {...rest} />
}

// ---------------------------------------------------------------------------
// Display
// ---------------------------------------------------------------------------

const BADGE_TONES = {
  gray: 'bg-slate-100 text-slate-600',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-rose-50 text-rose-700',
  amber: 'bg-amber-50 text-amber-800',
  blue: 'bg-sky-50 text-sky-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  teal: 'bg-teal-50 text-teal-700',
} as const
export type BadgeTone = keyof typeof BADGE_TONES

export function Badge({ tone = 'gray', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', BADGE_TONES[tone])}>
      {children}
    </span>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-xl bg-white shadow-card', className)}>{children}</div>
}

/** Card heading row: title on the left, optional controls on the right. */
export function CardHeader({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <h2 className="text-[15px] font-semibold text-slate-800">{title}</h2>
      {action}
    </div>
  )
}

export function PageHeader({
  title,
  description,
  actions,
  crumbs = [],
}: {
  title: string
  description?: string
  actions?: ReactNode
  /** Breadcrumb trail between "Home" and the title. */
  crumbs?: Array<{ label: string; to: string }>
}) {
  return (
    // One compact row: title (+ short description) left, breadcrumb and actions right.
    <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="text-lg font-semibold text-slate-800">{title}</h1>
        {description && (
          <p className="hidden truncate text-xs text-slate-400 md:block" title={description}>
            {description}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-400">
          <Link to="/" className="hover:text-emerald-600">
            Home
          </Link>
          {crumbs.map((c) => (
            <span key={c.to} className="flex items-center gap-1.5">
              <span aria-hidden>/</span>
              <Link to={c.to} className="hover:text-emerald-600">
                {c.label}
              </Link>
            </span>
          ))}
          <span aria-hidden>/</span>
          <span className="font-medium text-emerald-600">{title}</span>
        </nav>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <p className="text-sm font-medium text-slate-700">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-400">{children}</div>}
    </div>
  )
}

/** Round initials avatar with a stable colour per name. */
export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
  const tones = ['bg-emerald-100 text-emerald-700', 'bg-sky-100 text-sky-700', 'bg-amber-100 text-amber-800', 'bg-teal-100 text-teal-700', 'bg-rose-100 text-rose-700']
  const tone = tones[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % tones.length]
  const dims = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-12 w-12 text-base' }[size]
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', tone, dims)} aria-hidden>
      {initials || '?'}
    </span>
  )
}
