import { useState } from 'react'

import type { DashboardData, OrderStatus } from '../../api/types'
import { cn } from '../../lib/cn'
import { STATUS_COLOR, statusLabel } from '../../lib/orderStatus'

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

/** Rounded-top bar anchored to the baseline (4px data-end radius). */
function barPath(x: number, y: number, w: number, base: number): string {
  const h = base - y
  if (h <= 0) return ''
  const r = Math.min(4, h, w / 2)
  return `M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${base} Z`
}

/** Axis max and whole-number ticks (every gridline gets a label). */
function countAxis(value: number): { max: number; ticks: number[] } {
  const raw = Math.max(1, value)
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => raw / s <= 5) ?? 10 * magnitude
  const stepInt = Math.max(1, Math.round(step))
  const max = Math.ceil(raw / stepInt) * stepInt
  return { max, ticks: Array.from({ length: max / stepInt + 1 }, (_, i) => i * stepInt) }
}

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })
const DAY_LABEL = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const asDate = (iso: string) => new Date(`${iso}T00:00:00`)

export function ChartToggle({ table, onChange }: { table: boolean; onChange: (table: boolean) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium" role="group" aria-label="Chart view">
      {(['Chart', 'Table'] as const).map((label) => {
        const active = (label === 'Table') === table
        return (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(label === 'Table')}
            className={cn('rounded-md px-2.5 py-1', active ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700')}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

function LegendSwatch({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
}

// ---------------------------------------------------------------------------
// Grouped bars: orders created vs confirmed per day (one shared count axis)
// ---------------------------------------------------------------------------

const SERIES = [
  { key: 'created', label: 'Created', color: 'var(--color-series-1)' },
  { key: 'confirmed', label: 'Confirmed', color: 'var(--color-series-2)' },
] as const

export function ActivityChart({ daily, table }: { daily: DashboardData['daily']; table: boolean }) {
  const [hover, setHover] = useState<number | null>(null)

  if (table) {
    return (
      <table className="data-table" aria-label="Orders per day">
        <thead>
          <tr>
            <th>Day</th>
            <th className="text-right">Created</th>
            <th className="text-right">Confirmed</th>
          </tr>
        </thead>
        <tbody>
          {daily.map((d) => (
            <tr key={d.date}>
              <td>{DAY_LABEL.format(asDate(d.date))}</td>
              <td className="text-right tabular-nums">{d.created}</td>
              <td className="text-right tabular-nums">{d.confirmed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  const W = 560
  const H = 230
  const m = { top: 12, right: 8, bottom: 26, left: 30 }
  const plotW = W - m.left - m.right
  const plotH = H - m.top - m.bottom
  const base = m.top + plotH
  const { max, ticks } = countAxis(Math.max(...daily.flatMap((d) => [d.created, d.confirmed])))
  const groupW = plotW / daily.length
  const barW = Math.min(14, (groupW - 16) / 2)
  const gap = 2
  const y = (v: number) => base - (v / max) * plotH

  const hovered = hover !== null ? daily[hover] : null

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <LegendSwatch color={s.color} /> {s.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Orders created and confirmed per day, last 7 days">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.left} x2={W - m.right} y1={y(t)} y2={y(t)} stroke="#eef0f4" strokeWidth={1} />
            <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[10px]">
              {t}
            </text>
          </g>
        ))}
        {daily.map((d, i) => {
          const cx = m.left + groupW * i + groupW / 2
          const x0 = cx - barW - gap / 2
          return (
            <g key={d.date}>
              {hover === i && <rect x={m.left + groupW * i + 4} y={m.top} width={groupW - 8} height={plotH} rx={6} fill="#f5f3ff" />}
              <path d={barPath(x0, y(d.created), barW, base)} fill={SERIES[0].color} />
              <path d={barPath(x0 + barW + gap, y(d.confirmed), barW, base)} fill={SERIES[1].color} />
              <text x={cx} y={H - 8} textAnchor="middle" className="fill-slate-400 text-[10px]">
                {WEEKDAY.format(asDate(d.date))}
              </text>
              {/* Hit target: the whole day column, larger than the bars. */}
              <rect
                x={m.left + groupW * i}
                y={m.top}
                width={groupW}
                height={plotH + 16}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            </g>
          )
        })}
      </svg>
      {hovered && hover !== null && (
        <div
          className="pointer-events-none absolute top-8 z-10 -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
          style={{ left: `${((m.left + groupW * hover + groupW / 2) / W) * 100}%` }}
          role="tooltip"
        >
          <p className="mb-1 font-medium">{DAY_LABEL.format(asDate(hovered.date))}</p>
          {SERIES.map((s) => (
            <p key={s.key} className="flex items-center gap-1.5">
              <LegendSwatch color={s.color} /> {s.label}: <span className="font-semibold tabular-nums">{hovered[s.key]}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Donut: orders by status (part-to-whole), legend carries the values
// ---------------------------------------------------------------------------

const STATUS_ORDER: OrderStatus[] = ['DRAFT', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED']

export function StatusDonut({ counts }: { counts: Record<OrderStatus, number> }) {
  const [hover, setHover] = useState<OrderStatus | null>(null)
  const total = STATUS_ORDER.reduce((sum, s) => sum + (counts[s] ?? 0), 0)
  const R = 70
  const STROKE = 20
  const C = 2 * Math.PI * R
  const GAP = total > 0 && STATUS_ORDER.filter((s) => counts[s] > 0).length > 1 ? 2 : 0

  const present = STATUS_ORDER.filter((s) => counts[s] > 0)
  const lengths = present.map((status) => (counts[status] / total) * C)
  const segments = present.map((status, i) => ({
    status,
    dash: Math.max(0, lengths[i] - GAP),
    offset: lengths.slice(0, i).reduce((sum, l) => sum + l, 0),
  }))

  const focus = hover ?? null
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" role="img" aria-label={`Orders by status, ${total} in total`}>
          <circle cx={90} cy={90} r={R} fill="none" stroke="#f1f3f7" strokeWidth={STROKE} />
          {segments.map((seg) => (
            <circle
              key={seg.status}
              cx={90}
              cy={90}
              r={R}
              fill="none"
              stroke={STATUS_COLOR[seg.status]}
              strokeWidth={focus === seg.status ? STROKE + 4 : STROKE}
              strokeDasharray={`${seg.dash} ${C - seg.dash}`}
              strokeDashoffset={-seg.offset}
              opacity={focus && focus !== seg.status ? 0.35 : 1}
              onMouseEnter={() => setHover(seg.status)}
              onMouseLeave={() => setHover(null)}
              className="cursor-pointer transition-all"
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center" aria-live="polite">
          <span className="text-xs font-medium text-slate-400">{focus ? statusLabel(focus) : 'All orders'}</span>
          <span className="text-3xl font-bold tabular-nums text-slate-800">{focus ? counts[focus] : total}</span>
          {focus && total > 0 && <span className="text-xs text-slate-400">{Math.round((counts[focus] / total) * 100)}%</span>}
        </div>
      </div>
      <ul className="w-full space-y-2 text-sm" aria-label="Orders by status">
        {STATUS_ORDER.map((status) => (
          <li
            key={status}
            onMouseEnter={() => setHover(status)}
            onMouseLeave={() => setHover(null)}
            className={cn('flex items-center justify-between gap-3 rounded-md px-2 py-1', hover === status && 'bg-slate-50')}
          >
            <span className="flex items-center gap-2 text-slate-600">
              <LegendSwatch color={STATUS_COLOR[status]} /> {statusLabel(status)}
            </span>
            <span className="font-semibold tabular-nums text-slate-800">
              {counts[status] ?? 0}
              <span className="ml-1.5 text-xs font-normal text-slate-400">{total ? Math.round(((counts[status] ?? 0) / total) * 100) : 0}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Ring meter: a single share (e.g. delivered / all active orders)
// ---------------------------------------------------------------------------

export function RingMeter({ value, total, color, label }: { value: number; total: number; color: string; label: string }) {
  const R = 22
  const C = 2 * Math.PI * R
  const share = total > 0 ? value / total : 0
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90" role="img" aria-label={`${label}: ${Math.round(share * 100)}%`}>
      <circle cx={28} cy={28} r={R} fill="none" stroke="#eef0f4" strokeWidth={6} />
      <circle cx={28} cy={28} r={R} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" strokeDasharray={`${share * C} ${C}`} />
    </svg>
  )
}
