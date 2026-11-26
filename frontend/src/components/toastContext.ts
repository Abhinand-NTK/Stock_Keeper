import { createContext, useContext, type ReactNode } from 'react'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastApi {
  push: (toast: { tone: ToastTone; title: string; body?: ReactNode }) => void
  success: (title: string, body?: ReactNode) => void
  /** Show any thrown value as an error toast, with structured API details. */
  error: (error: unknown, fallbackTitle?: string) => void
}

export const ToastContext = createContext<ToastApi | null>(null)

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
