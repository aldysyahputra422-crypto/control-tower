import { LATE_ROUTE_THRESHOLD } from '@/lib/domain/constants'
import type { Advice } from '@/lib/domain/advisor'
import type { TowerData } from '@/lib/queries/tower'

/** Angka Studi Kasus, diambil dari objek yang sama dengan dasbor (tidak ada angka yang ditulis tangan). */
export type CaseStudyNumbers = {
  valueAtRisk: number
  batchesAtRisk: number
  /** Σ nilai semua batch (semua status). */
  stockValue: number
  demurrage: { trucks: number; rupiah: number }
  rangeDays: number
  stockAccuracy: number
  /** Gudang yang akurasinya di bawah ambang (dari kartu Advisor "akurasi"). */
  lowAccuracy: string[]
  /** Rute di atas ambang Advisor (+20% dari target), terlambat dulu. */
  slowRoutes: { label: string; avgHours: number; targetHours: number; delayPct: number; trips: number }[]
  routesTotal: number
  topAdvice: { kind: Advice['kind']; title: string; path?: string; reason: string; impactRp: number }[]
}

export function caseStudyNumbers(d: TowerData, routesTotal: number, topN = 3): CaseStudyNumbers {
  const names = new Map(d.warehouses.map((w) => [w.code, w.name]))
  return {
    valueAtRisk: d.kpi.valueAtRisk,
    batchesAtRisk: d.kpi.batchesAtRisk,
    stockValue: d.fefo.reduce((a, w) => a + w.batches.reduce((x, b) => x + b.valueRp, 0), 0),
    demurrage: d.kpi.demurrage,
    rangeDays: d.filters.rangeDays,
    stockAccuracy: d.kpi.stockAccuracy,
    lowAccuracy: d.advice.filter((a) => a.kind === 'akurasi').map((a) => names.get(a.warehouseCode) ?? a.warehouseCode),
    slowRoutes: d.slowRoutes.filter((r) => r.delayPct > LATE_ROUTE_THRESHOLD)
      .map(({ label, avgHours, targetHours, delayPct, trips }) => ({ label, avgHours, targetHours, delayPct, trips })),
    routesTotal,
    topAdvice: d.advice.slice(0, topN).map(({ kind, title, path, reason, impactRp }) => ({ kind, title, ...(path ? { path } : {}), reason, impactRp })),
  }
}
