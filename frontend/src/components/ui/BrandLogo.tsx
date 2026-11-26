import { useId } from 'react'

import { cn } from '../../lib/cn'

/**
 * StockFlow mark: an isometric stock crate with a rising flow arrow,
 * on a green-to-teal tile. Pure SVG, so it stays crisp at any size.
 */
export function BrandLogo({ size = 36, className }: { size?: number; className?: string }) {
  const gradient = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={cn('shrink-0', className)} role="img" aria-label="StockFlow">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#059669" />
          <stop offset="1" stopColor="#2dd4bf" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${gradient})`} />
      {/* crate: top face, left and right faces */}
      <path d="M20 9.5 29.5 14.5 20 19.5 10.5 14.5Z" fill="#ffffff" fillOpacity="0.95" />
      <path d="M10.5 16.6 19 21.1V30.8L10.5 26.3Z" fill="#ffffff" fillOpacity="0.72" />
      <path d="M29.5 16.6 21 21.1V30.8L29.5 26.3Z" fill="#ffffff" fillOpacity="0.5" />
      {/* flow arrow rising across the right face */}
      <path d="M22.8 26.4 27.2 22.2" stroke="#047857" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M24.4 21.9H27.5V25" stroke="#047857" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  )
}

/** Logo mark plus wordmark, for headers and the login page. */
export function BrandLockup({ size = 36, light = false, mark = true }: { size?: number; light?: boolean; mark?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      {mark && <BrandLogo size={size} />}
      <span className="leading-tight">
        <span className={cn('block text-[15px] font-bold tracking-tight', light ? 'text-white' : 'text-slate-800')}>
          Stock<span className={light ? 'text-emerald-200' : 'text-emerald-600'}>Flow</span>
        </span>
        <span className={cn('block text-[9px] font-semibold uppercase tracking-[0.22em]', light ? 'text-white/70' : 'text-slate-400')}>Order · Stock</span>
      </span>
    </span>
  )
}
