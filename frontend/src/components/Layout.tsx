import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'

import { CAPS, ROLES, type Capability } from '../api/types'
import { useAuth } from '../auth/authContext'
import { cn } from '../lib/cn'
import { Badge, type BadgeTone } from './ui/primitives'

interface NavItem {
  to: string
  label: string
  cap?: Capability
  end?: boolean
}

// Navigation is derived from the capabilities the API reports for the user.
const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/orders', label: 'Orders', cap: CAPS.ORDER_VIEW },
  { to: '/products', label: 'Products', cap: CAPS.PRODUCT_VIEW },
  { to: '/customers', label: 'Customers', cap: CAPS.CUSTOMER_MANAGE },
  { to: '/stock-adjustments', label: 'Stock ledger', cap: CAPS.STOCK_VIEW },
]

const ROLE_TONE: Record<string, BadgeTone> = {
  [ROLES.ADMIN]: 'indigo',
  [ROLES.SALES]: 'green',
  [ROLES.INVENTORY]: 'amber',
}

export function Layout() {
  const { can } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const items = NAV.filter((item) => !item.cap || can(item.cap))

  const links = (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={() => setMenuOpen(false)}
          className={({ isActive }) =>
            cn(
              'rounded-md px-3 py-2 text-sm font-medium transition-colors',
              isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-5 lg:flex">
        <Brand />
        <div className="mt-8 flex-1">{links}</div>
        <UserBox />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <Brand />
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-md px-2 py-1 text-sm text-slate-600 ring-1 ring-slate-300"
            aria-expanded={menuOpen}
          >
            Menu
          </button>
        </header>
        {menuOpen && (
          <div className="border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
            {links}
            <div className="mt-3 border-t border-slate-100 pt-3">
              <UserBox />
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function UserBox() {
  const { user, logout } = useAuth()
  if (!user) return null
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="truncate text-sm font-medium text-slate-900">{user.full_name}</p>
      <p className="truncate text-xs text-slate-500">@{user.username}</p>
      <div className="mt-2 flex items-center justify-between">
        {user.role && <Badge tone={ROLE_TONE[user.role] ?? 'gray'}>{user.role}</Badge>}
        <button type="button" onClick={logout} className="text-xs font-medium text-slate-600 hover:text-rose-600">
          Sign out
        </button>
      </div>
    </div>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">SF</span>
      <span className="text-base font-semibold text-slate-900">StockFlow</span>
    </div>
  )
}
