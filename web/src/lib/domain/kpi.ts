import {
  CHILLED_MAX_C, CHILLED_MIN_C, DEMURRAGE_COST_PER_NIGHT, EXCURSION_MIN_CONSECUTIVE, FROZEN_MAX_C,
} from './constants'

/** 1 − Σ|sistem − fisik| / Σ sistem. Tanpa data → 1. */
export function stockAccuracy(counts: { systemQty: number; physicalQty: number }[]): number {
  const sys = counts.reduce((a, c) => a + c.systemQty, 0)
  if (sys === 0) return 1
  const diff = counts.reduce((a, c) => a + Math.abs(c.systemQty - c.physicalQty), 0)
  return 1 - diff / sys
}

/** (rusak + retur) / diterima. Tanpa data → 0. */
export function damageReturnRate(rows: { received: number; damaged: number; returned: number }[]): number {
  const rec = rows.reduce((a, r) => a + r.received, 0)
  if (rec === 0) return 0
  return rows.reduce((a, r) => a + r.damaged + r.returned, 0) / rec
}

export function avgLeadTimeHours(shipments: { departedAt: string | Date; arrivedAt: string | Date }[]): number {
  if (shipments.length === 0) return 0
  const total = shipments.reduce(
    (a, s) => a + (new Date(s.arrivedAt).getTime() - new Date(s.departedAt).getTime()) / 3_600_000, 0)
  return total / shipments.length
}

export function slowestRoutes(
  rows: { routeId: string; avgHours: number; targetHours: number }[], n = 5,
): { routeId: string; avgHours: number; targetHours: number; delayPct: number }[] {
  return rows
    .map((r) => ({ ...r, delayPct: r.avgHours / r.targetHours - 1 }))
    .sort((a, b) => b.delayPct - a.delayPct)
    .slice(0, n)
}

/** Truk unik per plat×tanggal × biaya menginap per malam. */
export function demurrageSavings(rejections: { plate: string; date: string }[]): { trucks: number; rupiah: number } {
  const trucks = new Set(rejections.map((r) => `${r.plate}|${r.date}`)).size
  return { trucks, rupiah: trucks * DEMURRAGE_COST_PER_NIGHT }
}

function outOfRange(zone: string, c: number): boolean {
  return zone === 'frozen' ? c > FROZEN_MAX_C : c < CHILLED_MIN_C || c > CHILLED_MAX_C
}

/** Pembacaan suhu ada di dalam rentang target zona (chilled 2–8 °C, frozen ≤ −18 °C). */
export function zoneInRange(zone: string, c: number): boolean {
  return !outOfRange(zone, c)
}

/** 'menyimpang' bila ≥4 pembacaan berturut-turut (urut ts) di luar rentang dalam (now−24h, now]. */
export function zoneStatus(
  readings: { ts: string; celsius: number; zone: string }[], zone: string, now: Date,
): 'normal' | 'menyimpang' {
  const hi = now.getTime()
  const lo = hi - 24 * 3_600_000
  const rs = readings
    .map((r) => ({ t: new Date(r.ts).getTime(), c: r.celsius, z: r.zone }))
    .filter((r) => r.z === zone && r.t > lo && r.t <= hi)
    .sort((a, b) => a.t - b.t)
  let run = 0
  for (const r of rs) {
    run = outOfRange(zone, r.c) ? run + 1 : 0
    if (run >= EXCURSION_MIN_CONSECUTIVE) return 'menyimpang'
  }
  return 'normal'
}
