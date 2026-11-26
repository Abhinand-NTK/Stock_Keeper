import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { toApiError } from '../api/client'
import { useAuth } from '../auth/authContext'
import { Button, Card, Field, Input } from '../components/ui/primitives'

const DEMO_USERS = [
  { username: 'admin', role: 'Admin' },
  { username: 'sales', role: 'Sales User' },
  { username: 'inventory', role: 'Inventory Manager' },
]

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const from = (location.state as { from?: string } | null)?.from ?? '/'
  if (user) return <Navigate to={from} replace />

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('Enter your username and password.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await login(username.trim(), password)
      navigate(from, { replace: true })
    } catch (err) {
      const apiError = toApiError(err)
      setError(apiError.status === 401 ? 'Invalid username or password.' : apiError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-indigo-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">SF</span>
          <h1 className="mt-3 text-2xl font-semibold text-slate-900">StockFlow</h1>
          <p className="text-sm text-slate-500">Order &amp; stock management</p>
        </div>
        <Card className="p-6">
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <Field label="Username" htmlFor="username">
              <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
            </Field>
            <Field label="Password" htmlFor="password">
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {error && (
              <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" loading={submitting}>
              Sign in
            </Button>
          </form>
        </Card>
        {import.meta.env.DEV && (
          <div className="mt-4 rounded-lg bg-white/70 p-3 text-xs text-slate-600 ring-1 ring-slate-200">
            <p className="font-medium">Demo accounts (password: Passw0rd!)</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {DEMO_USERS.map((demo) => (
                <button
                  key={demo.username}
                  type="button"
                  onClick={() => {
                    setUsername(demo.username)
                    setPassword('Passw0rd!')
                  }}
                  className="rounded bg-slate-100 px-2 py-1 hover:bg-indigo-100"
                >
                  {demo.username} · {demo.role}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
