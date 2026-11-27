import type { ReactNode } from 'react'

/** Ikon garis buatan sendiri (tanpa pustaka ikon). */
const stroke = { 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const icons = {
  dashboard: (
    <svg viewBox="0 0 20 20" className="size-5" {...stroke}>
      <rect x="3" y="3" width="6" height="8" rx="2" /><rect x="11" y="3" width="6" height="5" rx="2" />
      <rect x="11" y="10" width="6" height="7" rx="2" /><rect x="3" y="13" width="6" height="4" rx="2" />
    </svg>
  ),
  truck: (
    <svg viewBox="0 0 20 20" className="size-5" {...stroke}>
      <path d="M2.5 5h9v8.5h-9z" /><path d="M11.5 7.5h3.2l2.8 3v3h-6" />
      <circle cx="6" cy="15.5" r="1.5" /><circle cx="14.5" cy="15.5" r="1.5" />
    </svg>
  ),
  thermometer: (
    <svg viewBox="0 0 20 20" className="size-5" {...stroke}>
      <path d="M8 11.2V4.5a2 2 0 0 1 4 0v6.7a3.5 3.5 0 1 1-4 0Z" /><path d="M10 8v5.5" /><path d="M14.5 5h2M14.5 8h2" />
    </svg>
  ),
  document: (
    <svg viewBox="0 0 20 20" className="size-5" {...stroke}>
      <path d="M5 2.5h6.5L15 6v11.5H5z" /><path d="M11.5 2.5V6H15" /><path d="M7.5 10h5M7.5 13h3.5" />
    </svg>
  ),
  calendar: (
    <svg viewBox="0 0 20 20" className="size-4" {...stroke}>
      <rect x="3" y="4.5" width="14" height="12.5" rx="2.5" /><path d="M3 8.5h14M7 2.5v3M13 2.5v3" />
    </svg>
  ),
  warehouse: (
    <svg viewBox="0 0 20 20" className="size-4" {...stroke}>
      <path d="M2.5 8 10 3.5 17.5 8v8.5h-15z" /><path d="M6 16.5v-5h8v5M6 14h8" />
    </svg>
  ),
  swap: (
    <svg viewBox="0 0 20 20" className="size-4" {...stroke}>
      <path d="M3.5 7h12l-3-3M16.5 13h-12l3 3" />
    </svg>
  ),
  route: (
    <svg viewBox="0 0 20 20" className="size-4" {...stroke}>
      <circle cx="5" cy="5" r="2" /><circle cx="15" cy="15" r="2" /><path d="M7 5h5.5a2.5 2.5 0 0 1 0 5h-5a2.5 2.5 0 0 0 0 5H13" />
    </svg>
  ),
  thermo: (
    <svg viewBox="0 0 20 20" className="size-4" {...stroke}>
      <path d="M8 11.2V4.5a2 2 0 0 1 4 0v6.7a3.5 3.5 0 1 1-4 0Z" /><path d="M10 8v5.5" />
    </svg>
  ),
  truckSm: (
    <svg viewBox="0 0 20 20" className="size-4" {...stroke}>
      <path d="M2.5 5h9v8.5h-9z" /><path d="M11.5 7.5h3.2l2.8 3v3h-6" />
      <circle cx="6" cy="15.5" r="1.5" /><circle cx="14.5" cy="15.5" r="1.5" />
    </svg>
  ),
  clipboard: (
    <svg viewBox="0 0 20 20" className="size-4" {...stroke}>
      <rect x="4.5" y="3.5" width="11" height="14" rx="2" /><path d="M7.5 3.5V2.5h5v1M7.5 10.5l1.8 1.8 3.4-3.6" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 16 16" className="size-3.5" {...stroke}>
      <path d="m3.5 8.5 3 3 6-7" />
    </svg>
  ),
  clock: (
    <svg viewBox="0 0 16 16" className="size-3.5" {...stroke}>
      <circle cx="8" cy="8" r="5.5" /><path d="M8 5v3.2l2 1.3" />
    </svg>
  ),
  x: (
    <svg viewBox="0 0 16 16" className="size-3.5" {...stroke}>
      <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 16 16" className="size-3.5" {...stroke}>
      <path d="M8 2.5 14 13H2Z" /><path d="M8 6.5v3M8 11.3v.2" />
    </svg>
  ),
  pin: (
    <svg viewBox="0 0 16 16" className="size-3.5" {...stroke}>
      <path d="M3 13.5h10M4.5 13.5V6L8 3.5 11.5 6v7.5" />
    </svg>
  ),
} satisfies Record<string, ReactNode>

