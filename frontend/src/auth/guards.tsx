import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'

import type { Capability } from '../api/types'
import { FullPageSpinner } from '../components/ui/Spinner'
import { useAuth } from './authContext'

/** Renders child routes only for a logged-in user. */
export function RequireAuth() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <FullPageSpinner />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

/** Route-level capability gate. The API enforces the same rule; this keeps the UI honest. */
export function RequireCapability({ cap, children }: { cap: Capability; children: ReactNode }) {
  const { can } = useAuth()
  if (!can(cap)) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <h2 className="font-semibold">Not available for your role</h2>
        <p className="mt-1 text-sm">Ask an administrator if you need access to this page.</p>
      </div>
    )
  }
  return <>{children}</>
}

/** Inline helper: render children only when the user has the capability. */
export function Can({ cap, children }: { cap: Capability; children: ReactNode }) {
  const { can } = useAuth()
  return can(cap) ? <>{children}</> : null
}
