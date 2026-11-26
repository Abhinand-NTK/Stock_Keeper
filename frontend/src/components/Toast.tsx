import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'

import { toApiError } from '../api/client'
import { cn } from '../lib/cn'
import { ApiErrorDetails } from './ApiErrorDetails'
import { ToastContext, type ToastApi, type ToastTone as Tone } from './toastContext'

interface Toast {
  id: number
  tone: Tone
  title: string
  body?: ReactNode
}

const TONE_STYLES: Record<Tone, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  info: 'border-sky-200 bg-sky-50 text-sky-900',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), [])

  const push = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId.current++
      setToasts((all) => [...all.slice(-3), { ...toast, id }])
      setTimeout(() => dismiss(id), toast.tone === 'error' ? 10_000 : 4_000)
    },
    [dismiss],
  )

  const api = useMemo<ToastApi>(
    () => ({
      push,
      success: (title, body) => push({ tone: 'success', title, body }),
      error: (error, fallbackTitle) => {
        const apiError = toApiError(error)
        push({
          tone: 'error',
          title: apiError.message || fallbackTitle || 'Something went wrong',
          body: <ApiErrorDetails error={apiError} />,
        })
      },
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-end gap-2 p-4 sm:bottom-4 sm:right-4 sm:left-auto">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={cn('pointer-events-auto w-full max-w-sm rounded-lg border p-3 shadow-lg', TONE_STYLES[toast.tone])}
          >
            <div className="flex items-start gap-2">
              <p className="flex-1 text-sm font-medium">{toast.title}</p>
              <button type="button" onClick={() => dismiss(toast.id)} className="text-xs opacity-60 hover:opacity-100" aria-label="Dismiss">
                ✕
              </button>
            </div>
            {toast.body && <div className="mt-1 text-xs">{toast.body}</div>}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
