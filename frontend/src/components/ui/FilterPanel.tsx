import { Eraser, Filter, SlidersHorizontal } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'

import { cn } from '../../lib/cn'
import { Button, Panel, PanelAction } from './primitives'

export type FilterField =
  | { type: 'text'; key: string; label: string; placeholder?: string; wide?: boolean }
  | { type: 'select'; key: string; label: string; options: Array<{ value: string; label: string }>; placeholder?: string }
  | { type: 'date'; key: string; label: string }
  | { type: 'toggle'; key: string; label: string }

export type FilterValues = Record<string, string>

const fieldClass =
  'peer block h-11 w-full rounded-lg border-0 bg-white px-3.5 pt-2 text-sm text-slate-800 ring-1 ring-inset ring-slate-200 ' +
  'placeholder:text-slate-400 transition-shadow hover:ring-slate-300 focus:ring-2 focus:ring-emerald-500'

/** Input with its label sitting on the top border (outlined style). */
export function FloatingField({ label, htmlFor, children, active }: { label: string; htmlFor: string; children: ReactNode; active?: boolean }) {
  return (
    <div className="relative">
      {children}
      <label
        htmlFor={htmlFor}
        className={cn(
          'pointer-events-none absolute -top-2 left-2.5 bg-white px-1 text-[11px] font-medium transition-colors',
          active ? 'text-emerald-700' : 'text-slate-500',
        )}
      >
        {label}
      </label>
    </div>
  )
}

/**
 * Standalone filter card. Users edit a draft, then press Filter (or Enter) to
 * apply; Clear resets everything. The header can hold page actions such as
 * "New product", and "Advanced search" collapses the field grid.
 */
export function FilterPanel({
  title,
  subtitle,
  icon,
  fields,
  values,
  onApply,
  onClear,
  actions,
  defaultOpen = true,
}: {
  title: string
  /** Defaults to a hint, or the number of applied filters. */
  subtitle?: string
  icon?: ReactNode
  fields: FilterField[]
  /** Currently applied values (e.g. from the URL). */
  values: FilterValues
  onApply: (values: FilterValues) => void
  onClear: () => void
  /** Extra buttons in the header bar, after "Advanced search". */
  actions?: ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const [draft, setDraft] = useState<FilterValues>(values)
  const appliedKey = JSON.stringify(values)
  const [lastApplied, setLastApplied] = useState(appliedKey)

  // When applied values change from outside (URL, Clear), refresh the draft.
  if (appliedKey !== lastApplied) {
    setLastApplied(appliedKey)
    setDraft(values)
  }

  const activeCount = fields.filter((f) => values[f.key]).length
  const set = (key: string, value: string) => setDraft((d) => ({ ...d, [key]: value }))

  function submit(event: FormEvent) {
    event.preventDefault()
    onApply(Object.fromEntries(fields.map((f) => [f.key, (draft[f.key] ?? '').trim()])))
  }

  return (
    <Panel
      title={title}
      subtitle={subtitle ?? (activeCount > 0 ? `${activeCount} filter${activeCount > 1 ? 's' : ''} applied` : 'Search and narrow down the list')}
      icon={icon}
      actions={
        <>
          <PanelAction icon={<SlidersHorizontal className="h-4 w-4" />} onClick={() => setOpen((v) => !v)} active={open}>
            Advanced search
            {activeCount > 0 && <span className="rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white">{activeCount}</span>}
          </PanelAction>
          {actions}
        </>
      }
    >
      {open && (
        <form onSubmit={submit} className="p-5" role="search" aria-label={`${title} filters`}>
          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            {fields.map((field) => {
              const id = `filter-${field.key}`
              const value = draft[field.key] ?? ''
              if (field.type === 'toggle') {
                return (
                  <label key={field.key} className="flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3.5 text-sm text-slate-700 ring-1 ring-inset ring-slate-200 hover:ring-slate-300">
                    <input
                      id={id}
                      type="checkbox"
                      checked={value === 'true'}
                      onChange={(e) => set(field.key, e.target.checked ? 'true' : '')}
                      className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                    />
                    {field.label}
                  </label>
                )
              }
              return (
                <div key={field.key} className={cn(field.type === 'text' && field.wide && 'sm:col-span-2')}>
                  <FloatingField label={field.label} htmlFor={id} active={Boolean(value)}>
                    {field.type === 'select' ? (
                      <select id={id} value={value} onChange={(e) => set(field.key, e.target.value)} className={cn(fieldClass, 'pr-9', !value && 'text-slate-400')}>
                        <option value="">{field.placeholder ?? 'Any'}</option>
                        {field.options.map((o) => (
                          <option key={o.value} value={o.value} className="text-slate-800">
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={id}
                        type={field.type === 'date' ? 'date' : 'search'}
                        value={value}
                        placeholder={field.type === 'text' ? field.placeholder : undefined}
                        onChange={(e) => set(field.key, e.target.value)}
                        className={fieldClass}
                      />
                    )}
                  </FloatingField>
                </div>
              )
            })}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button
              variant="danger"
              icon={<Eraser className="h-4 w-4" />}
              onClick={() => {
                setDraft({})
                onClear()
              }}
            >
              Clear
            </Button>
            <Button type="submit" variant="dark" icon={<Filter className="h-4 w-4" />}>
              Filter
            </Button>
          </div>
        </form>
      )}
    </Panel>
  )
}
