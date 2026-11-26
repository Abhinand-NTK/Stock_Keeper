import { BarChart3, PackageCheck, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { toApiError } from '../api/client'
import { useAuth } from '../auth/authContext'
import { BrandLockup } from '../components/ui/BrandLogo'
import { Button, Field, Input } from '../components/ui/primitives'

const DEMO_USERS = [
  { username: 'admin', role: 'Admin' },
  { username: 'sales', role: 'Sales User' },
  { username: 'inventory', role: 'Inventory Manager' },
]

const HIGHLIGHTS = [
  { icon: PackageCheck, title: 'Stock you can trust', text: 'Reservations are atomic, so the last units are never sold twice.' },
  { icon: BarChart3, title: 'Live order pipeline', text: 'Draft, confirm, ship and deliver with a full audit trail.' },
  { icon: ShieldCheck, title: 'Role-based access', text: 'Admins, sales and warehouse each see exactly what they need.' },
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
    <div className="flex min-h-screen bg-canvas">
      {/* Brand panel */}
      <div className="relative hidden w-[46%] overflow-hidden bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-400 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10" aria-hidden />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-white/10" aria-hidden />
        <div className="relative">
          <span className="inline-flex rounded-2xl bg-white/15 p-1.5 pr-4 ring-1 ring-white/20 backdrop-blur">
            <BrandLockup size={38} light />
          </span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">Orders and inventory, in one calm place.</h2>
          <ul className="mt-8 space-y-5">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <h.icon className="h-5 w-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-medium">{h.title}</span>
                  <span className="text-sm text-white/80">{h.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/70">Wholesale order &amp; stock management</p>
      </div>

      {/* Form */}
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <BrandLockup size={40} />
          </div>
          <h1 className="text-2xl font-semibold text-slate-800">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to continue to StockFlow.</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-5 rounded-xl bg-white p-6 shadow-card" noValidate>
            <Field label="Username" htmlFor="username">
              <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
            </Field>
            <Field label="Password" htmlFor="password">
              <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {error && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full py-2.5" loading={submitting}>
              Sign in
            </Button>
          </form>

          {import.meta.env.DEV && (
            <div className="mt-5 rounded-xl bg-white/70 p-4 text-xs text-slate-500 ring-1 ring-slate-100">
              <p className="font-medium text-slate-600">Demo accounts · password Passw0rd!</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {DEMO_USERS.map((demo) => (
                  <button
                    key={demo.username}
                    type="button"
                    onClick={() => {
                      setUsername(demo.username)
                      setPassword('Passw0rd!')
                    }}
                    className="rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700 hover:bg-emerald-100"
                  >
                    {demo.username} · {demo.role}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
