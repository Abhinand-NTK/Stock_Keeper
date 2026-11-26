import { lazy, type ReactNode } from 'react'
import { Link, Route, Routes } from 'react-router-dom'

import { CAPS, type Capability } from './api/types'
import { RequireAuth, RequireCapability } from './auth/guards'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'

// Each page is its own chunk; <Layout> shows the shared <Loader> while one loads.
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const ProductsPage = lazy(() => import('./features/products/ProductsPage').then((m) => ({ default: m.ProductsPage })))
const CustomersPage = lazy(() => import('./features/customers/CustomersPage').then((m) => ({ default: m.CustomersPage })))
const OrdersPage = lazy(() => import('./features/orders/OrdersPage').then((m) => ({ default: m.OrdersPage })))
const OrderDetailPage = lazy(() => import('./features/orders/OrderDetailPage').then((m) => ({ default: m.OrderDetailPage })))
const OrderBuilderPage = lazy(() => import('./features/orders/OrderBuilderPage').then((m) => ({ default: m.OrderBuilderPage })))
const StockAdjustmentsPage = lazy(() => import('./features/stock/StockAdjustmentsPage').then((m) => ({ default: m.StockAdjustmentsPage })))

const guard = (cap: Capability, page: ReactNode) => <RequireCapability cap={cap}>{page}</RequireCapability>

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="products" element={guard(CAPS.PRODUCT_VIEW, <ProductsPage />)} />
          <Route path="customers" element={guard(CAPS.CUSTOMER_MANAGE, <CustomersPage />)} />
          <Route path="orders" element={guard(CAPS.ORDER_VIEW, <OrdersPage />)} />
          <Route path="orders/new" element={guard(CAPS.ORDER_EDIT, <OrderBuilderPage />)} />
          <Route path="orders/:id" element={guard(CAPS.ORDER_VIEW, <OrderDetailPage />)} />
          <Route path="orders/:id/edit" element={guard(CAPS.ORDER_EDIT, <OrderBuilderPage />)} />
          <Route path="stock-adjustments" element={guard(CAPS.STOCK_VIEW, <StockAdjustmentsPage />)} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  )
}

function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-lg font-semibold text-slate-800">Page not found</h1>
      <Link to="/" className="mt-2 inline-block text-sm font-medium text-emerald-600 hover:underline">
        Back to dashboard
      </Link>
    </div>
  )
}
