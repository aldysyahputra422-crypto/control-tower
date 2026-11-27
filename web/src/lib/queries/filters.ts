import { WAREHOUSE_ORDER, type WarehouseCode } from '@/lib/domain/constants'

export const RANGE_OPTIONS = [7, 14, 30] as const
export type RangeDays = (typeof RANGE_OPTIONS)[number]
export type WarehouseFilter = 'ALL' | WarehouseCode
export type TowerFilters = { warehouse: WarehouseFilter; rangeDays: RangeDays }

export const DEFAULT_FILTERS: TowerFilters = { warehouse: 'ALL', rangeDays: 30 }

type Param = string | string[] | undefined
const first = (v: Param) => (Array.isArray(v) ? v[0] : v)

/** `?gudang=SDA&rentang=30` → filter; nilai tidak dikenal jatuh ke default (ALL / 30). */
export function parseTowerFilters(sp: Record<string, Param>): TowerFilters {
  const g = first(sp.gudang)?.trim().toUpperCase()
  const r = first(sp.rentang)?.trim()
  const warehouse: WarehouseFilter = g && (WAREHOUSE_ORDER as readonly string[]).includes(g)
    ? (g as WarehouseCode) : DEFAULT_FILTERS.warehouse
  const n = r && /^\d+$/.test(r) ? Number(r) : NaN
  const rangeDays = (RANGE_OPTIONS as readonly number[]).includes(n) ? (n as RangeDays) : DEFAULT_FILTERS.rangeDays
  return { warehouse, rangeDays }
}

/** URL kanonik untuk filter; nilai default tidak ditulis. */
export function towerHref(f: TowerFilters): string {
  const q = new URLSearchParams()
  if (f.warehouse !== DEFAULT_FILTERS.warehouse) q.set('gudang', f.warehouse)
  if (f.rangeDays !== DEFAULT_FILTERS.rangeDays) q.set('rentang', String(f.rangeDays))
  const s = q.toString()
  return s ? `/?${s}` : '/'
}
