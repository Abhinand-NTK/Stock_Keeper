import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { tokenStore } from '../api/client'
import { qk } from '../api/endpoints'
import { CAPS, ROLES, type Capability, type Me, type Order, type RoleName } from '../api/types'
import { AuthProvider } from '../auth/AuthProvider'
import { ToastProvider } from '../components/Toast'

// Same matrix as the backend's apps/accounts/roles.py.
const ROLE_CAPS: Record<RoleName, Capability[]> = {
  [ROLES.ADMIN]: Object.values(CAPS),
  [ROLES.SALES]: [CAPS.PRODUCT_VIEW, CAPS.CUSTOMER_MANAGE, CAPS.ORDER_VIEW, CAPS.ORDER_EDIT, CAPS.ORDER_CONFIRM, CAPS.ORDER_CANCEL],
  [ROLES.INVENTORY]: [CAPS.PRODUCT_VIEW, CAPS.STOCK_ADJUST, CAPS.STOCK_VIEW, CAPS.ORDER_VIEW, CAPS.ORDER_SHIP],
}

export function makeUser(role: RoleName): Me {
  return {
    id: 1,
    username: role.toLowerCase().replace(/\s+/g, ''),
    email: 'user@example.test',
    full_name: `Test ${role}`,
    role,
    capabilities: ROLE_CAPS[role],
  }
}

export function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 7,
    order_number: 'ORD-2026-000007',
    customer: { id: 3, name: 'Acme Corp', email: 'buy@acme.test', is_active: true },
    order_date: '2026-11-26',
    status: 'DRAFT',
    total_amount: '37.50',
    item_count: 1,
    created_by: { id: 1, username: 'sales', full_name: 'Sam Seller' },
    created_at: '2026-11-26T10:00:00Z',
    updated_at: '2026-11-26T10:00:00Z',
    items: [{ id: 1, product: 5, product_sku: 'AB-100', product_name: 'Hex Bolt', quantity: 3, unit_price: '12.50', line_total: '37.50' }],
    allowed_transitions: ['CONFIRMED', 'CANCELLED'],
    is_editable: true,
    ...overrides,
  }
}

interface Options {
  role?: RoleName | null
  route?: string
  path?: string
  /** Cache entries to seed before the first render. */
  queryData?: Array<[QueryKey, unknown]>
}

/** Render inside every app provider, logged in as `role` (null = anonymous). */
export function renderApp(ui: ReactElement, { role = ROLES.ADMIN, route = '/', path = '*', queryData = [] }: Options = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  })
  if (role) {
    tokenStore.set('test-access', 'test-refresh')
    queryClient.setQueryData(qk.me, makeUser(role))
  }
  for (const [key, data] of queryData) queryClient.setQueryData(key, data)
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path={path} element={ui} />
              {path !== '*' && <Route path="*" element={<div>other page</div>} />}
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...result, queryClient }
}
