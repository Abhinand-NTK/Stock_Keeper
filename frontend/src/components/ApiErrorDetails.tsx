import type { ApiError } from '../api/client'
import type { StockShortage } from '../api/types'

function isShortageList(details: unknown): details is StockShortage[] {
  return Array.isArray(details) && details.every((d) => d && typeof d === 'object' && 'requested' in d && 'available' in d)
}

/** Flatten nested DRF validation details into "items[1].quantity: ..." lines. */
function flatten(details: unknown, prefix = ''): string[] {
  if (typeof details === 'string') return [prefix ? `${prefix}: ${details}` : details]
  if (Array.isArray(details)) {
    return details.flatMap((value, index) =>
      value && typeof value === 'object' && !Array.isArray(value) ? flatten(value, `${prefix}[${index + 1}]`) : flatten(value, prefix),
    )
  }
  if (details && typeof details === 'object') {
    return Object.entries(details).flatMap(([key, value]) =>
      flatten(value, key === 'non_field_errors' ? prefix : prefix ? `${prefix}.${key}` : key),
    )
  }
  return []
}

/** Structured rendering of the `details` of an API error. */
export function ApiErrorDetails({ error }: { error: ApiError }) {
  if (error.code === 'insufficient_stock' && isShortageList(error.details)) {
    return (
      <table className="mt-1 w-full text-left" aria-label="Stock shortages">
        <thead>
          <tr className="opacity-70">
            <th className="py-0.5 pr-2 font-medium">Product</th>
            <th className="py-0.5 pr-2 text-right font-medium">Requested</th>
            <th className="py-0.5 pr-2 text-right font-medium">Available</th>
            <th className="py-0.5 text-right font-medium">Short</th>
          </tr>
        </thead>
        <tbody>
          {error.details.map((s) => (
            <tr key={s.product}>
              <td className="py-0.5 pr-2">
                <span className="font-mono">{s.product}</span>
                {s.name && <span className="block opacity-70">{s.name}</span>}
              </td>
              <td className="py-0.5 pr-2 text-right tabular-nums">{s.requested}</td>
              <td className="py-0.5 pr-2 text-right tabular-nums">{s.available}</td>
              <td className="py-0.5 text-right font-semibold tabular-nums">{s.requested - s.available}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  if (error.code === 'validation_error') {
    const lines = flatten(error.details)
    if (lines.length <= 1) return null // the message already says it
    return (
      <ul className="mt-1 list-disc space-y-0.5 pl-4">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    )
  }

  if (error.code === 'invalid_status_transition' && error.details && typeof error.details === 'object') {
    const { allowed } = error.details as { allowed?: string[] }
    return <p>Allowed next status: {allowed?.length ? allowed.join(', ') : 'none (final status)'}</p>
  }

  return null
}

/** Inline (non-toast) error panel for pages and forms. */
export function ErrorPanel({ error, title }: { error: ApiError; title?: string }) {
  return (
    <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
      <p className="font-medium">{title ?? error.message}</p>
      {title && <p>{error.message}</p>}
      <div className="text-xs">
        <ApiErrorDetails error={error} />
      </div>
    </div>
  )
}
