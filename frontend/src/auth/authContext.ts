import { createContext, useContext } from 'react'

import type { Capability, Me } from '../api/types'

export interface AuthState {
  user: Me | null
  /** True while we still don't know whether a stored token is valid. */
  isLoading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
  can: (capability: Capability) => boolean
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
