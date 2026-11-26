import { cleanParams, get, patch, post } from './client'
import type {
  Customer,
  DashboardData,
  CustomerInput,
  Me,
  Order,
  OrderHistoryEntry,
  OrderInput,
  OrderSummary,
  Paginated,
  Product,
  ProductInput,
  StockAdjustment,
  TransitionTarget,
} from './types'

export type Params = Record<string, string | number | boolean | undefined | null>

// Query keys live next to the endpoints so invalidation stays consistent.
export const qk = {
  me: ['me'] as const,
  dashboard: ['dashboard'] as const,
  products: {
    all: ['products'] as const,
    list: (params: Params) => ['products', 'list', params] as const,
    detail: (id: number) => ['products', 'detail', id] as const,
    categories: ['products', 'categories'] as const,
    lowStock: ['products', 'low-stock'] as const,
  },
  customers: {
    all: ['customers'] as const,
    list: (params: Params) => ['customers', 'list', params] as const,
  },
  orders: {
    all: ['orders'] as const,
    list: (params: Params) => ['orders', 'list', params] as const,
    detail: (id: number) => ['orders', 'detail', id] as const,
    history: (id: number) => ['orders', 'history', id] as const,
  },
  adjustments: {
    all: ['stock-adjustments'] as const,
    list: (params: Params) => ['stock-adjustments', 'list', params] as const,
  },
}

export const authApi = {
  login: (username: string, password: string) =>
    post<{ access: string; refresh: string }>('/auth/token/', { username, password }),
  me: () => get<Me>('/auth/me/'),
}

export const dashboardApi = {
  get: () => get<DashboardData>('/dashboard/'),
}

export const productsApi = {
  list: (params: Params) => get<Paginated<Product>>('/products/', { params: cleanParams(params) }),
  get: (id: number) => get<Product>(`/products/${id}/`),
  create: (data: ProductInput) => post<Product>('/products/', data),
  update: (id: number, data: Partial<ProductInput>) => patch<Product>(`/products/${id}/`, data),
  deactivate: (id: number) => post<Product>(`/products/${id}/deactivate/`),
  activate: (id: number) => post<Product>(`/products/${id}/activate/`),
  adjustStock: (id: number, change_quantity: number, reason: string) =>
    post<StockAdjustment>(`/products/${id}/adjust-stock/`, { change_quantity, reason }),
  categories: () => get<string[]>('/products/categories/'),
  lowStock: () => get<Paginated<Product>>('/products/low-stock/', { params: { page_size: 10 } }),
}

export const customersApi = {
  list: (params: Params) => get<Paginated<Customer>>('/customers/', { params: cleanParams(params) }),
  create: (data: CustomerInput) => post<Customer>('/customers/', data),
  update: (id: number, data: Partial<CustomerInput>) => patch<Customer>(`/customers/${id}/`, data),
}

const TRANSITION_PATH: Record<TransitionTarget, string> = {
  CONFIRMED: 'confirm',
  SHIPPED: 'ship',
  DELIVERED: 'deliver',
  CANCELLED: 'cancel',
}

export const ordersApi = {
  list: (params: Params) => get<Paginated<OrderSummary>>('/orders/', { params: cleanParams(params) }),
  get: (id: number) => get<Order>(`/orders/${id}/`),
  create: (data: OrderInput) => post<Order>('/orders/', data),
  update: (id: number, data: Partial<OrderInput>) => patch<Order>(`/orders/${id}/`, data),
  transition: (id: number, target: TransitionTarget) => post<Order>(`/orders/${id}/${TRANSITION_PATH[target]}/`),
  history: (id: number) => get<OrderHistoryEntry[]>(`/orders/${id}/history/`),
}

export const adjustmentsApi = {
  list: (params: Params) =>
    get<Paginated<StockAdjustment>>('/stock-adjustments/', { params: cleanParams(params) }),
}
