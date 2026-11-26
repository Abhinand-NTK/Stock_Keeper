import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import { revokeSession, SESSION_EXPIRED_EVENT, tokenStore } from '../api/client'
import { authApi, qk } from '../api/endpoints'
import { AuthContext, type AuthState } from './authContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [hasToken, setHasToken] = useState(() => Boolean(tokenStore.access))

  const meQuery = useQuery({
    queryKey: qk.me,
    queryFn: authApi.me,
    enabled: hasToken,
    staleTime: 5 * 60_000,
    retry: false,
  })

  const logout = useCallback(() => {
    revokeSession()
    setHasToken(false)
    // Drop every cached response so the next user never sees stale data.
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, logout)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, logout)
  }, [logout])

  const login = useCallback(
    async (username: string, password: string) => {
      const tokens = await authApi.login(username, password)
      tokenStore.set(tokens.access, tokens.refresh)
      queryClient.clear()
      const me = await authApi.me()
      queryClient.setQueryData(qk.me, me)
      setHasToken(true)
    },
    [queryClient],
  )

  const user = hasToken ? (meQuery.data ?? null) : null

  const value = useMemo<AuthState>(
    () => ({
      user,
      isLoading: hasToken && meQuery.isPending,
      login,
      logout,
      can: (capability) => Boolean(user?.capabilities.includes(capability)),
    }),
    [user, hasToken, meQuery.isPending, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
