import { Link, Route, Routes } from 'react-router-dom'

import { CAPS } from './api/types'
import { RequireAuth, RequireCapability } from './auth/guards'
import { Layout } from './components/Layout'
import { CustomersPage } from './features/customers/CustomersPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { OrderBuilderPage } from './features/orders/OrderBuilderPage'
import { OrderDetailPage } from './features/orders/OrderDetailPage'
import { OrdersPage } from './features/orders/OrdersPage'
import { ProductsPage } from './features/products/ProductsPage'
import { StockAdjustmentsPage } from './features/stock/StockAdjustmentsPage'
import { LoginPage } from './pages/LoginPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="products" element={<RequireCapability cap={CAPS.PRODUCT_VIEW}><ProductsPage /></RequireCapability>} />
          <Route path="customers" element={<RequireCapability cap={CAPS.CUSTOMER_MANAGE}><CustomersPage /></RequireCapability>} />
          <Route path="orders" element={<RequireCapability cap={CAPS.ORDER_VIEW}><OrdersPage /></RequireCapability>} />
          <Route path="orders/new" element={<RequireCapability cap={CAPS.ORDER_EDIT}><OrderBuilderPage /></RequireCapability>} />
          <Route path="orders/:id" element={<RequireCapability cap={CAPS.ORDER_VIEW}><OrderDetailPage /></RequireCapability>} />
          <Route path="orders/:id/edit" element={<RequireCapability cap={CAPS.ORDER_EDIT}><OrderBuilderPage /></RequireCapability>} />
          <Route path="stock-adjustments" element={<RequireCapability cap={CAPS.STOCK_VIEW}><StockAdjustmentsPage /></RequireCapability>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  )
}

function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-lg font-semibold text-slate-900">Page not found</h1>
      <Link to="/" className="mt-2 inline-block text-sm text-indigo-600 hover:underline">
        Back to dashboard
      </Link>
    </div>
  )
}
