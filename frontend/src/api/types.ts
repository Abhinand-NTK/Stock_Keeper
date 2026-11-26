// Shapes returned by the Django REST API. Money is always a decimal *string*
// (e.g. "12.50") so no precision is lost in JSON.

export type Money = string

export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export const ROLES = {
  ADMIN: 'Admin',
  SALES: 'Sales User',
  INVENTORY: 'Inventory Manager',
} as const
export type RoleName = (typeof ROLES)[keyof typeof ROLES]

export const CAPS = {
  PRODUCT_VIEW: 'product.view',
  PRODUCT_MANAGE: 'product.manage',
  STOCK_ADJUST: 'stock.adjust',
  STOCK_VIEW: 'stock.view',
  CUSTOMER_MANAGE: 'customer.manage',
  ORDER_VIEW: 'order.view',
  ORDER_EDIT: 'order.edit',
  ORDER_CONFIRM: 'order.confirm',
  ORDER_SHIP: 'order.ship',
  ORDER_DELIVER: 'order.deliver',
  ORDER_CANCEL: 'order.cancel',
} as const
export type Capability = (typeof CAPS)[keyof typeof CAPS]

export interface Me {
  id: number
  username: string
  email: string
  full_name: string
  role: RoleName | null
  capabilities: Capability[]
}

export interface UserSummary {
  id: number
  username: string
  full_name: string
}

export interface Product {
  id: number
  name: string
  sku: string
  description: string
  category: string
  unit_price: Money
  stock_quantity: number
  reorder_level: number
  is_active: boolean
  is_low_stock: boolean
  created_at: string
  updated_at: string
}

export interface ProductInput {
  name: string
  sku: string
  description: string
  category: string
  unit_price: string
  stock_quantity?: number
  reorder_level: number
}

export interface StockAdjustment {
  id: number
  product: number
  product_sku: string
  product_name: string
  previous_quantity: number
  change_quantity: number
  new_quantity: number
  reason: string
  changed_by: UserSummary
  changed_at: string
}

export interface Customer {
  id: number
  name: string
  email: string
  phone: string
  billing_address: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type CustomerInput = Pick<Customer, 'name' | 'email' | 'phone' | 'billing_address' | 'is_active'>

export interface CustomerSummary {
  id: number
  name: string
  email: string
  is_active: boolean
}

export const ORDER_STATUSES = ['DRAFT', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]
export type TransitionTarget = Exclude<OrderStatus, 'DRAFT'>

export interface OrderItem {
  id: number
  product: number
  product_sku: string
  product_name: string
  quantity: number
  unit_price: Money
  line_total: Money
}

export interface OrderSummary {
  id: number
  order_number: string
  customer: CustomerSummary
  order_date: string
  status: OrderStatus
  total_amount: Money
  item_count: number
  created_by: UserSummary
  created_at: string
  updated_at: string
}

export interface Order extends OrderSummary {
  items: OrderItem[]
  allowed_transitions: TransitionTarget[]
  is_editable: boolean
}

export interface OrderInput {
  customer: number
  items: { product: number; quantity: number }[]
}

export interface OrderHistoryEntry {
  id: number
  action: 'created' | 'updated' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled'
  from_status: OrderStatus | null
  to_status: OrderStatus
  performed_by: UserSummary
  performed_at: string
  note: string
}

/** Detail row of an `insufficient_stock` error. */
export interface StockShortage {
  product: string
  product_id: number
  name: string
  requested: number
  available: number
}

export interface DashboardData {
  kpis: {
    revenue: Money
    revenue_orders: number
    average_order_value: Money
    orders_total: number
    orders_this_week: number
    open_orders: number
    low_stock_count: number
  }
  orders_by_status: Record<OrderStatus, number>
  daily: { date: string; created: number; confirmed: number }[]
  recent_orders: { id: number; order_number: string; customer: string; status: OrderStatus; total_amount: Money; created_at: string }[]
  low_stock: { id: number; sku: string; name: string; stock_quantity: number; reorder_level: number }[]
}
