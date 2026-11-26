import { useIsFetching, useIsMutating, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Bell,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PackageSearch,
  PlusCircle,
  RefreshCw,
  Search,
  ShoppingCart,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Outlet, useLocation, useNavigate, type Location } from 'react-router-dom'

import { CAPS, ROLES, type Capability } from '../api/types'
import { useAuth } from '../auth/authContext'
import { useDashboard } from '../features/dashboard/hooks'
import { cn } from '../lib/cn'
import { Loader, ProgressBar } from './ui/Loader'
import { BrandLockup, BrandLogo } from './ui/BrandLogo'
import { Avatar, Badge, type BadgeTone } from './ui/primitives'

// ---------------------------------------------------------------------------
// Navigation model (filtered by the capabilities the API reports)
// ---------------------------------------------------------------------------

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  cap?: Capability
  /** Custom active test (defaults to path prefix). */
  match?: (loc: Location) => boolean
}

interface NavGroup {
  id: string
  label: string
  icon: LucideIcon
  items: NavItem[]
}

const isPath = (path: string, exact = false) => (loc: Location) =>
  exact ? loc.pathname === path : loc.pathname === path || loc.pathname.startsWith(`${path}/`)

const NAV: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, match: isPath('/', true) }],
  },
  {
    id: 'sales',
    label: 'Sales',
    icon: ShoppingCart,
    items: [
      { to: '/orders', label: 'Orders', icon: ShoppingCart, cap: CAPS.ORDER_VIEW, match: (l) => isPath('/orders')(l) && l.pathname !== '/orders/new' },
      { to: '/orders/new', label: 'New order', icon: PlusCircle, cap: CAPS.ORDER_EDIT, match: isPath('/orders/new', true) },
      { to: '/customers', label: 'Customers', icon: Users, cap: CAPS.CUSTOMER_MANAGE },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: Package,
    items: [
      { to: '/products', label: 'Products', icon: Package, cap: CAPS.PRODUCT_VIEW, match: (l) => isPath('/products')(l) && !l.search.includes('low_stock=true') },
      { to: '/products?low_stock=true', label: 'Low-stock alerts', icon: AlertTriangle, cap: CAPS.PRODUCT_VIEW, match: (l) => isPath('/products')(l) && l.search.includes('low_stock=true') },
      { to: '/stock-adjustments', label: 'Stock ledger', icon: ClipboardList, cap: CAPS.STOCK_VIEW },
    ],
  },
]

const ROLE_TONE: Record<string, BadgeTone> = {
  [ROLES.ADMIN]: 'emerald',
  [ROLES.SALES]: 'blue',
  [ROLES.INVENTORY]: 'amber',
}

function useNavGroups() {
  const { can } = useAuth()
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.cap || can(i.cap)) })).filter((g) => g.items.length > 0)
}

const itemActive = (item: NavItem, loc: Location) => (item.match ?? isPath(item.to))(loc)

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

export function Layout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const [lastPath, setLastPath] = useState(location.pathname)

  if (location.pathname !== lastPath) {
    setLastPath(location.pathname)
    setMobileOpen(false)
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen shrink-0 lg:flex">
        <Sidebar collapsed={collapsed} onToggleCollapsed={() => setCollapsed((v) => !v)} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <Sidebar collapsed={false} onClose={() => setMobileOpen(false)} />
          <button type="button" aria-label="Close menu" className="flex-1 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onOpenMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Suspense fallback={<Loader label="Loading page…" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sidebar: dark icon rail + menu panel
// ---------------------------------------------------------------------------

function Sidebar({ collapsed, onToggleCollapsed, onClose }: { collapsed: boolean; onToggleCollapsed?: () => void; onClose?: () => void }) {
  const groups = useNavGroups()
  const location = useLocation()
  const { logout } = useAuth()
  const routeGroup = groups.find((g) => g.items.some((i) => itemActive(i, location)))?.id ?? groups[0]?.id
  const [picked, setPicked] = useState<string | null>(null)
  const [lastKey, setLastKey] = useState(location.key)
  const [menuSearch, setMenuSearch] = useState('')

  // A route change re-focuses the group that owns the current page.
  if (location.key !== lastKey) {
    setLastKey(location.key)
    setPicked(null)
  }
  const current = groups.find((g) => g.id === (picked ?? routeGroup)) ?? groups[0]
  const term = menuSearch.trim().toLowerCase()
  const visibleItems = term ? groups.flatMap((g) => g.items).filter((i) => i.label.toLowerCase().includes(term)) : current?.items ?? []

  // Shared proportions: 60px header row, 36px controls, 12px side padding.
  const railButton = 'flex h-9 w-9 items-center justify-center rounded-lg transition-colors'

  return (
    <div className="flex h-full border-r border-slate-200/80 bg-white">
      {/* Icon rail */}
      <div className="flex w-14 flex-col items-center border-r border-slate-100">
        <Link to="/" className="flex h-[60px] items-center" aria-label="StockFlow home">
          <BrandLogo size={34} />
        </Link>
        <nav className="mt-3 flex flex-1 flex-col items-center gap-1.5" aria-label="Sections">
          {groups.map((g) => {
            const active = g.id === current?.id
            return (
              <button
                key={g.id}
                type="button"
                title={g.label}
                aria-label={g.label}
                aria-pressed={active}
                onClick={() => {
                  setPicked(g.id)
                  setMenuSearch('')
                  if (collapsed) onToggleCollapsed?.()
                }}
                className={cn(railButton, active ? 'bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-700')}
              >
                <g.icon className="h-4 w-4" />
              </button>
            )
          })}
        </nav>
        <div className="flex flex-col items-center gap-1.5 pb-3">
          <button type="button" onClick={logout} title="Sign out" aria-label="Sign out" className={cn(railButton, 'text-slate-400 hover:bg-rose-50 hover:text-rose-500')}>
            <LogOut className="h-4 w-4" />
          </button>
          {onToggleCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapsed}
              title={collapsed ? 'Expand menu' : 'Collapse menu'}
              aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
              className={cn(railButton, 'text-slate-400 hover:bg-slate-50 hover:text-slate-700')}
            >
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Menu panel */}
      {!collapsed && (
        <div className="flex w-52 flex-col">
          <div className="flex h-[60px] items-center justify-between border-b border-slate-100 px-3">
            <BrandLockup mark={false} />
            {onClose && (
              <button type="button" onClick={onClose} aria-label="Close menu" className={cn(railButton, 'text-slate-400 hover:bg-slate-50 hover:text-slate-700')}>
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="space-y-3 px-3 pt-3">
            <p className="px-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{term ? 'Search results' : current?.label}</p>
            <div className="relative">
              <input
                type="search"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Search menu"
                aria-label="Search menu"
                className="h-9 w-full rounded-lg border-0 bg-slate-50 pl-3 pr-8 text-xs text-slate-700 ring-1 ring-inset ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500"
              />
              <Search className="pointer-events-none absolute right-3 top-3 h-3.5 w-3.5 text-slate-400" />
            </div>
          </div>

          <nav className="scroll-thin mt-2 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Main">
            {visibleItems.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">No matching pages.</p>}
            {visibleItems.map((item) => {
              const active = itemActive(item, location)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-colors',
                    active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                  )}
                >
                  {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-emerald-500" aria-hidden />}
                  <item.icon className={cn('h-4 w-4 shrink-0', active ? 'text-emerald-600' : 'text-slate-400 group-hover:text-slate-600')} />
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <p className="border-t border-slate-100 px-3 py-3 text-[10px] text-slate-400">StockFlow · wholesale operations</p>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Top bar
// ---------------------------------------------------------------------------

function TopBar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fetching = useIsFetching()
  const mutating = useIsMutating()
  const [query, setQuery] = useState('')

  function onSearch(event: FormEvent) {
    event.preventDefault()
    const q = query.trim()
    navigate(q ? `/orders?search=${encodeURIComponent(q)}` : '/orders')
  }

  const tiles: Array<{ label: string; icon: LucideIcon; to: string; cap?: Capability }> = [
    { label: 'New order', icon: PlusCircle, to: '/orders/new', cap: CAPS.ORDER_EDIT },
    { label: 'Orders', icon: ShoppingCart, to: '/orders', cap: CAPS.ORDER_VIEW },
    { label: 'Customers', icon: Users, to: '/customers', cap: CAPS.CUSTOMER_MANAGE },
    { label: 'Find a product', icon: PackageSearch, to: '/products', cap: CAPS.PRODUCT_VIEW },
    { label: 'Stock ledger', icon: ClipboardList, to: '/stock-adjustments', cap: CAPS.STOCK_VIEW },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 backdrop-blur">
      <div className="flex h-[60px] items-center gap-3 px-4 sm:px-6">
        <TileButton label="Open menu" onClick={onOpenMenu} className="lg:hidden">
          <Menu className="h-4 w-4" />
        </TileButton>

        <div className="hidden items-center gap-2 md:flex">
          {tiles
            .filter((t) => !t.cap || can(t.cap))
            .map((t) => (
              <TileButton key={t.to} label={t.label} onClick={() => navigate(t.to)}>
                <t.icon className="h-4 w-4" />
              </TileButton>
            ))}
        </div>

        {can(CAPS.ORDER_VIEW) && (
          <form onSubmit={onSearch} role="search" className="relative ml-2 hidden max-w-xs flex-1 xl:block">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search orders, customers…"
              aria-label="Search orders"
              className="h-10 w-full rounded-lg border-0 bg-slate-50 pl-3 pr-10 text-sm text-slate-700 ring-1 ring-inset ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500"
            />
            <button type="submit" className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-400 hover:text-emerald-600" aria-label="Search">
              <Search className="h-4 w-4" />
            </button>
          </form>
        )}

        <div className="ml-auto flex items-center gap-2">
          <TileButton label="Refresh data" onClick={() => void queryClient.invalidateQueries()}>
            <RefreshCw className={cn('h-4 w-4', fetching > 0 && 'animate-spin')} />
          </TileButton>
          <NotificationsMenu />
          <UserCard />
        </div>
      </div>
      {/* API activity indicator for every request and mutation */}
      <ProgressBar active={fetching + mutating > 0} />
    </header>
  )
}

function TileButton({ label, onClick, children, className }: { label: string; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 transition-all',
        'hover:-translate-y-0.5 hover:bg-gradient-to-br hover:from-emerald-600 hover:to-emerald-500 hover:text-white hover:shadow-glow',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Close a popover on outside click or Escape. */
function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return { open, setOpen, ref }
}

function NotificationsMenu() {
  const { can } = useAuth()
  const { open, setOpen, ref } = usePopover()
  const dashboard = useDashboard(can(CAPS.ORDER_VIEW))
  const items = dashboard.data?.low_stock ?? []
  const count = dashboard.data?.kpis.low_stock_count ?? 0

  return (
    <div ref={ref} className="relative">
      <TileButton label={`Notifications${count ? ` (${count} low-stock products)` : ''}`} onClick={() => setOpen(!open)}>
        <Bell className="h-4 w-4" />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {count}
          </span>
        )}
      </TileButton>
      {open && (
        <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-100">
          <div className="flex items-center justify-between bg-gradient-to-r from-shell to-emerald-900 px-4 py-3 text-white">
            <p className="text-sm font-semibold">Notifications</p>
            {count > 0 && <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs">{count} low stock</span>}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-400">You're all caught up.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-50 overflow-y-auto">
              {items.map((p) => (
                <li key={p.id}>
                  <Link to={`/products?search=${encodeURIComponent(p.sku)}`} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-slate-50">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                      <AlertTriangle className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="block truncate font-medium text-slate-800">{p.name}</span>
                      <span className="text-xs text-slate-500">
                        {p.stock_quantity} left · reorder at {p.reorder_level}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

const CLOCK = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function UserCard() {
  const { user, logout } = useAuth()
  const { open, setOpen, ref } = usePopover()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  if (!user) return null
  return (
    <div ref={ref} className="relative ml-1">
      <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-3 rounded-xl py-1 pl-1 pr-3 hover:bg-slate-50" aria-label="Account menu" aria-expanded={open}>
        <span className="relative">
          <Avatar name={user.full_name} />
          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-teal-400 ring-2 ring-white" aria-hidden />
        </span>
        <span className="hidden text-left md:block">
          <span className="block text-sm font-semibold leading-tight text-slate-800">{user.full_name}</span>
          <span className="block text-[11px] font-medium uppercase leading-tight tracking-wide text-slate-400">{user.role}</span>
          <span className="block text-[11px] leading-tight text-slate-400">{CLOCK.format(now)}</span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-100">
          <div className="flex items-center gap-3 bg-gradient-to-r from-shell to-emerald-900 px-4 py-4 text-white">
            <Avatar name={user.full_name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.full_name}</p>
              <p className="truncate text-xs text-emerald-200">@{user.username}</p>
            </div>
          </div>
          <div className="px-4 py-3">{user.role && <Badge tone={ROLE_TONE[user.role] ?? 'gray'}>{user.role}</Badge>}</div>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 border-t border-slate-100 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}
