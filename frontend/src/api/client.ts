import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'

// ---------------------------------------------------------------------------
// Token storage
// ---------------------------------------------------------------------------

const ACCESS_KEY = 'stockflow.access'
const REFRESH_KEY = 'stockflow.refresh'

export const tokenStore = {
  get access() {
    return localStorage.getItem(ACCESS_KEY)
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY)
  },
  set(access: string, refresh?: string) {
    localStorage.setItem(ACCESS_KEY, access)
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

/** Fired when the session can no longer be refreshed; AuthProvider logs out. */
export const SESSION_EXPIRED_EVENT = 'stockflow:session-expired'

// ---------------------------------------------------------------------------
// Errors: every failure is normalised to ApiError mirroring the backend shape
// { code, message, details }.
// ---------------------------------------------------------------------------

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }

  /** Field errors for forms, e.g. { sku: ["already exists"] }. */
  get fieldErrors(): Record<string, string[]> {
    if (this.code !== 'validation_error' || !this.details || typeof this.details !== 'object' || Array.isArray(this.details)) {
      return {}
    }
    const out: Record<string, string[]> = {}
    for (const [key, value] of Object.entries(this.details as Record<string, unknown>)) {
      if (Array.isArray(value) && value.every((v) => typeof v === 'string')) out[key] = value as string[]
    }
    return out
  }
}

interface ErrorBody {
  code?: string
  message?: string
  details?: unknown
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (axios.isAxiosError(error)) {
    const body = (error.response?.data ?? {}) as ErrorBody
    if (!error.response) {
      return new ApiError(0, 'network_error', 'Cannot reach the server. Check your connection and try again.')
    }
    return new ApiError(
      error.response.status,
      body.code ?? 'http_error',
      body.message ?? `Request failed (${error.response.status}).`,
      body.details ?? null,
    )
  }
  return new ApiError(0, 'unknown_error', error instanceof Error ? error.message : 'Something went wrong.')
}

// ---------------------------------------------------------------------------
// Axios instance with JWT handling
// ---------------------------------------------------------------------------

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 20_000,
})

http.interceptors.request.use((config) => {
  const token = tokenStore.access
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

// One refresh at a time: concurrent 401s wait for the same promise.
let refreshing: Promise<string> | null = null

async function refreshAccessToken(): Promise<string> {
  const refresh = tokenStore.refresh
  if (!refresh) throw new Error('No refresh token')
  // The API rotates refresh tokens: the old one is blacklisted, so keep the new one.
  const { data } = await axios.post<{ access: string; refresh?: string }>(`${http.defaults.baseURL}/auth/token/refresh/`, { refresh })
  tokenStore.set(data.access, data.refresh)
  return data.access
}

/**
 * Blacklist the refresh token on the server (best effort) and forget both tokens.
 * Sent without the interceptors so an expired access token cannot interfere.
 */
export function revokeSession(): void {
  const refresh = tokenStore.refresh
  tokenStore.clear()
  if (refresh) {
    axios.post(`${http.defaults.baseURL}/auth/logout/`, { refresh }).catch(() => {
      // Offline or already invalid: the token still expires on its own.
    })
  }
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean }

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined
    const isAuthCall = config?.url?.includes('/auth/token')
    if (error.response?.status === 401 && config && !config._retried && !isAuthCall && tokenStore.refresh) {
      config._retried = true
      try {
        refreshing ??= refreshAccessToken().finally(() => {
          refreshing = null
        })
        const access = await refreshing
        config.headers.set('Authorization', `Bearer ${access}`)
        return http(config)
      } catch {
        tokenStore.clear()
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
      }
    } else if (error.response?.status === 401 && !isAuthCall) {
      tokenStore.clear()
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    }
    return Promise.reject(toApiError(error))
  },
)

/** Typed helpers that always reject with ApiError. */
export async function get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return (await http.get<T>(url, config)).data
}
export async function post<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return (await http.post<T>(url, body, config)).data
}
export async function patch<T>(url: string, body?: unknown): Promise<T> {
  return (await http.patch<T>(url, body)).data
}

/** Drop empty values so they are not sent as filters. */
export function cleanParams(params: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    out[key] = value as string | number | boolean
  }
  return out
}
