import { and, gt, gte, inArray, lte, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import { effectiveScope, listBookings, type BookingStatus } from '@/lib/booking/service'
import { buildAdvice, type Advice, type AdvisorInput } from '@/lib/domain/advisor'
import {
  BOOKING_HORIZON_DAYS, MAX_TRUCKS_PER_DAY, SLOT_WINDOWS, WAREHOUSE_ORDER,
} from '@/lib/domain/constants'
import { addDays, todayWIB } from '@/lib/domain/dates'
import { UNLOADING_WINDOWS, clashTimes, minutesLabel, toMinutes, type DefrostEntry } from '@/lib/domain/defrost'
import { fefoStatus, valueAtRisk, type FefoStatus } from '@/lib/domain/fefo'
import {
  avgLeadTimeHours, damageReturnRate, demurrageSavings, slowestRoutes, stockAccuracy, zoneStatus,
} from '@/lib/domain/kpi'
import { maskPhone, normalizePhone } from '@/lib/domain/phone'
import type { RangeDays, TowerFilters, WarehouseFilter } from './filters'

export type Zone = 'chilled' | 'frozen'

export type TowerArgs = {
  scope: string
  warehouse: WarehouseFilter
  rangeDays: RangeDays
  /** 'YYYY-MM-DD' WIB */
  today: string
  /** Batas atas pembacaan suhu (ts <= now). Default: jam sekarang. */
  now?: Date
}

export type Rupiah = { trucks: number; rupiah: number }

export type TowerData = {
  today: string
  filters: TowerFilters
  /** Periode berjalan dan periode sebelumnya yang sama panjang (inklusif). */
  period: { from: string; to: string; prevFrom: string; prevTo: string }
  warehouses: { code: string; name: string; city?: string }[]
  kpi: {
    /** Σ nilai batch merah + hitam (snapshot stok saat ini). */
    valueAtRisk: number
    /** Σ nilai batch kuning. */
    nilaiWaspada: number
    batchesAtRisk: number
    batchesWaspada: number
    /** Rasio 0–1 dari cycle count di periode. */
    stockAccuracy: number
    stockAccuracyCounts: number
    /** Rasio 0–1 dari penerimaan di periode. */
    damageReturnRate: number
    avgLeadTimeHours: number
    targetLeadTimeHours: number
    leadTimeTrips: number
    /** Riwayat penolakan bersama (seed) di periode; tidak terpengaruh sesi demo. */
    demurrage: Rupiah
    /** Penolakan di sandbox pemanggil (semua tanggal); nol di luar mode demo. */
    demurrageSession: Rupiah
    /**
     * Nilai periode sebelumnya untuk badge perubahan; null bila periode itu tanpa data.
     * VaR/nilai waspada tidak punya pembanding: stok adalah snapshot, tidak ada riwayat stok.
     */
    prev: {
      stockAccuracy: number | null
      damageReturnRate: number | null
      avgLeadTimeHours: number | null
      demurrage: Rupiah | null
    }
  }
  leadTimeDaily: { date: string; avgHours: number | null; trips: number }[]
  slowRoutes: {
    routeId: string; label: string; avgHours: number; targetHours: number; delayPct: number; trips: number
  }[]
  trucksToday: {
    code: string; name: string; used: number; capacity: number
    slots: { slot: 1 | 2; window: string; plate: string | null; status: BookingStatus | null }[]
  }[]
  fefo: {
    code: string; name: string
    zones: { zone: Zone; currentC: number | null; readingAt: string | null; status: 'normal' | 'menyimpang' }[]
    /** Status gudang = zona terburuk. */
    status: 'normal' | 'menyimpang'
    batches: {
      id: string; skuCode: string; skuName: string; zone: Zone; qtyCartons: number; unitCostRp: number
      expiry: string; daysLeft: number; damaged: boolean; status: FefoStatus; valueRp: number
      /** Lot produksi (bisa tersebar di beberapa gudang). */
      lotCode: string
    }[]
  }[]
  advice: Advice[]
  /**
   * Grafik suhu 24 jam (now − 24 jam s/d now) per gudang × ruang menurut filter, dengan jadwal defrost dan jam bongkar
   * truk yang jatuh di rentang itu. Waktu = ISO.
   */
  temps24h: {
    from: string; to: string
    warehouses: {
      code: string; name: string
      /** Jam bongkar (slot 1/2) kemarin dan hari ini yang terlihat; booked = ada truk terdaftar di slot itu. */
      unloading: { start: string; end: string; window: string; booked: boolean }[]
      rooms: {
        zone: Zone; currentC: number | null; status: 'normal' | 'menyimpang'
        /** Bacaan tiap 10 menit, urut waktu. */
        readings: { ts: string; c: number }[]
        defrost: { start: string; end: string; time: string }[]
        /** Jam defrost harian yang jatuh di jam bongkar ('09.30'). */
        clashTimes: string[]
      }[]
    }[]
  }
  /** Peta jaringan kirim: pabrik, gudang, rute pabrik → gudang (periode berjalan), dan jalur mutasi antargudang. */
  network: {
    factories: { code: string; name: string; city: string }[]
    warehouses: { code: string; name: string; city: string }[]
    /** Rute ke gudang yang terlihat menurut filter; avgHours null bila belum ada perjalanan di periode. */
    routes: { id: string; factoryCode: string; warehouseCode: string; km: number; targetHours: number; avgHours: number | null; trips: number }[]
    /** Pasangan gudang (a < b menurut urutan gudang) yang terlihat menurut filter. */
    lanes: { a: string; b: string; km: number }[]
    /** Mutasi yang sedang disarankan (saran mutasi teratas), bila ada. */
    advised: { from: string; to: string; batchId: string } | null
  }
  gateLog: {
    id: string; warehouseCode: string; warehouseName: string; date: string; slot: 1 | 2; slotWindow: string
    sjCode: string; driverName: string; phoneMasked: string; plate: string; gatePass: string
    photoTruckKey: string | null; photoDocKey: string | null
    status: BookingStatus; waStatus: string; createdAt: string
    /** Boleh diubah statusnya oleh pemanggil (milik sandbox-nya di demo; selalu di non-demo). */
    editable: boolean
  }[]
}

const DAY_MS = 86_400_000
const dayNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY_MS
const rank = (c: string) => {
  const i = (WAREHOUSE_ORDER as readonly string[]).indexOf(c)
  return i < 0 ? 99 : i
}
const byOrder = <T extends { code: string }>(a: T, b: T) => rank(a.code) - rank(b.code) || a.code.localeCompare(b.code)
const inPeriod = (d: string, from: string, to: string) => d >= from && d <= to

function maskedPhone(raw: string): string {
  const p = normalizePhone(raw)
  return p ? maskPhone(p) : '****'
}

type ShipmentLeg = { routeId: string; arrivedDate: string; departedAt: Date; arrivedAt: Date; targetHours: number }

function leadTime(legs: ShipmentLeg[]) {
  const avg = avgLeadTimeHours(legs)
  const target = legs.length ? legs.reduce((a, l) => a + l.targetHours, 0) / legs.length : 0
  return { avg, target, trips: legs.length }
}

function routeSummary(
  legs: ShipmentLeg[],
  routes: { id: string; targetHours: number; label: string; warehouseCode: string; factoryCode: string }[],
) {
  return routes.flatMap((r) => {
    const own = legs.filter((l) => l.routeId === r.id)
    if (own.length === 0) return []
    return [{
      routeId: r.id, label: r.label, warehouseCode: r.warehouseCode, factoryCode: r.factoryCode,
      avgHours: avgLeadTimeHours(own), targetHours: r.targetHours, trips: own.length,
    }]
  })
}

/** Semua angka halaman Control Tower dalam satu objek (dipakai Task 11–13). */
export async function getTowerData(args: TowerArgs): Promise<TowerData> {
  const { scope, warehouse, rangeDays, today } = args
  const now = args.now ?? new Date()
  const demo = effectiveScope(scope) !== 'shared'
  const whFilter = warehouse === 'ALL' ? null : warehouse
  const matchWh = (code: string) => whFilter === null || code === whFilter

  const from = addDays(today, -(rangeDays - 1))
  const prevTo = addDays(from, -1)
  const prevFrom = addDays(prevTo, -(rangeDays - 1))
  const advisorFrom = addDays(today, -29)

  // ── data mentah (berurutan agar ramah pool kecil) ──────────────────────────
  const whRows = (await db.select({ code: t.warehouses.code, name: t.warehouses.name, city: t.warehouses.city }).from(t.warehouses)).sort(byOrder)
  const names = new Map(whRows.map((w) => [w.code, w.name]))
  const factoryRows = (await db.select({ code: t.factories.code, name: t.factories.name, city: t.factories.city }).from(t.factories))
    .sort((a, b) => a.code.localeCompare(b.code))
  const factoryName = new Map(factoryRows.map((f) => [f.code, f.name]))
  const factoryCity = new Map(factoryRows.map((f) => [f.code, f.city]))
  const routeRows = (await db.select().from(t.routes)).map((r) => ({
    id: r.id, warehouseCode: r.warehouseCode, factoryCode: r.factoryCode, targetHours: Number(r.targetHours), km: Number(r.distanceKm),
    label: `${factoryName.get(r.factoryCode) ?? r.factoryCode} → ${names.get(r.warehouseCode) ?? r.warehouseCode}`,
  }))
  const skuRows = await db.select().from(t.skus)
  const sku = new Map(skuRows.map((s) => [s.code, s]))
  const batchRows = await db.select().from(t.batches)
  const countRows = await db.select().from(t.cycleCounts)
    .where(gte(t.cycleCounts.countDate, prevFrom < advisorFrom ? prevFrom : advisorFrom))
  const receiptRows = await db.select().from(t.receipts).where(gte(t.receipts.receiptDate, prevFrom))
  const earliest = prevFrom < advisorFrom ? prevFrom : advisorFrom
  const shipRows = await db.select({
    routeId: t.shipments.routeId, warehouseCode: t.shipments.warehouseCode,
    departedAt: t.shipments.departedAt, arrivedAt: t.shipments.arrivedAt, targetHours: t.shipments.targetHours,
  }).from(t.shipments).where(and(
    sql`${t.shipments.arrivedAt} is not null`, sql`${t.shipments.departedAt} is not null`,
    gte(t.shipments.arrivedAt, new Date(`${earliest}T00:00:00+07:00`)),
  ))
  const rejectionRows = await db.select({
    scope: t.rejections.scope, warehouseCode: t.rejections.warehouseCode, date: t.rejections.date, plate: t.rejections.plate,
  }).from(t.rejections).where(inArray(t.rejections.scope, demo ? ['shared', scope] : ['shared']))
  const demandRows = await db.select({
    warehouseCode: t.demandDaily.warehouseCode, skuCode: t.demandDaily.skuCode,
    cartons: sql<string>`avg(${t.demandDaily.cartons})`,
  }).from(t.demandDaily).groupBy(t.demandDaily.warehouseCode, t.demandDaily.skuCode)
  const distRows = await db.select().from(t.distances)
  // Satu pencarian indeks (wh, zone, ts desc) per gudang × zona, bukan sort penuh DISTINCT ON.
  const latestTemps = await db.execute<{ warehouse_code: string; zone: string; ts: Date | string; celsius: string }>(sql`
    select w.code as warehouse_code, z.zone, r.ts, r.celsius
    from warehouses w
    cross join (values ('chilled'), ('frozen')) as z(zone)
    cross join lateral (
      select tr.ts, tr.celsius from temperature_readings tr
      where tr.warehouse_code = w.code and tr.zone = z.zone and tr.ts <= ${now.toISOString()}
      order by tr.ts desc limit 1
    ) r`)
  const recentTemps = await db.select().from(t.temperatureReadings).where(and(
    gt(t.temperatureReadings.ts, new Date(now.getTime() - DAY_MS)), lte(t.temperatureReadings.ts, now),
  ))
  const defrostRows: DefrostEntry[] = (await db.select().from(t.defrostSchedules)).map((r) => ({
    warehouseCode: r.warehouseCode, zone: r.zone as Zone, startTime: r.startTime, minutes: r.minutes,
  }))
  // kemarin ikut dibaca: grafik suhu 24 jam bisa memuat jam bongkar kemarin sore
  const next7 = await listBookings(scope, addDays(today, -1), addDays(today, 6))

  // ── FEFO & VaR ───────────────────────────────────────────────────────────────
  const batches = batchRows.flatMap((b) => {
    const s = sku.get(b.skuCode)
    if (!s) return []
    return [{
      id: b.id, warehouseCode: b.warehouseCode, skuCode: b.skuCode, skuName: s.name, zone: s.zone as Zone,
      qtyCartons: b.qtyCartons, unitCostRp: s.unitCostRp, expiry: b.expiryDate,
      daysLeft: dayNum(b.expiryDate) - dayNum(today), damaged: b.damaged,
      status: fefoStatus(b.expiryDate, today, b.damaged), valueRp: b.qtyCartons * s.unitCostRp, lotCode: b.lotCode,
    }]
  }).sort((a, b) => (a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : a.id < b.id ? -1 : 1))
  const scopedBatches = batches.filter((b) => matchWh(b.warehouseCode))
  const v = valueAtRisk(scopedBatches.map((b) => ({ expiry: b.expiry, qty: b.qtyCartons, unitCost: b.unitCostRp, damaged: b.damaged })), today)

  const zonesByWh = new Map<string, TowerData['fefo'][number]['zones']>()
  for (const w of whRows) {
    const zs = (['chilled', 'frozen'] as const).map((zone) => {
      const latest = latestTemps.rows.find((r) => r.warehouse_code === w.code && r.zone === zone)
      const readings = recentTemps.filter((r) => r.warehouseCode === w.code)
        .map((r) => ({ ts: r.ts.toISOString(), celsius: Number(r.celsius), zone: r.zone }))
      return {
        zone,
        currentC: latest ? Number(latest.celsius) : null,
        readingAt: latest ? new Date(latest.ts).toISOString() : null,
        status: zoneStatus(readings, zone, now),
      }
    })
    zonesByWh.set(w.code, zs)
  }

  const fefo: TowerData['fefo'] = whRows.filter((w) => matchWh(w.code)).map((w) => {
    const zones = zonesByWh.get(w.code)!
    return {
      code: w.code, name: w.name, zones,
      status: zones.some((z) => z.status === 'menyimpang') ? 'menyimpang' : 'normal',
      batches: scopedBatches.filter((b) => b.warehouseCode === w.code).map((b) => ({
        id: b.id, skuCode: b.skuCode, skuName: b.skuName, zone: b.zone, qtyCartons: b.qtyCartons, unitCostRp: b.unitCostRp,
        expiry: b.expiry, daysLeft: b.daysLeft, damaged: b.damaged, status: b.status, valueRp: b.valueRp, lotCode: b.lotCode,
      })),
    }
  })

  // ── KPI periode ──────────────────────────────────────────────────────────────
  const counts = (a: string, b: string) => countRows.filter((c) => matchWh(c.warehouseCode) && inPeriod(c.countDate, a, b))
  const receipts = (a: string, b: string) => receiptRows.filter((r) => matchWh(r.warehouseCode) && inPeriod(r.receiptDate, a, b))
    .map((r) => ({ received: r.qtyReceived, damaged: r.qtyDamaged, returned: r.qtyReturned }))
  const legsAll: (ShipmentLeg & { warehouseCode: string })[] = shipRows.map((s) => ({
    routeId: s.routeId, warehouseCode: s.warehouseCode, departedAt: s.departedAt!, arrivedAt: s.arrivedAt!,
    arrivedDate: todayWIB(s.arrivedAt!), targetHours: Number(s.targetHours),
  })).filter((l) => l.arrivedAt.getTime() <= now.getTime())
  const legs = (a: string, b: string) => legsAll.filter((l) => matchWh(l.warehouseCode) && inPeriod(l.arrivedDate, a, b))
  const shared = rejectionRows.filter((r) => r.scope === 'shared' && matchWh(r.warehouseCode))
  const demurrage = (a: string, b: string) => demurrageSavings(shared.filter((r) => inPeriod(r.date, a, b)))

  const curCounts = counts(from, today)
  const prevCounts = counts(prevFrom, prevTo)
  const curReceipts = receipts(from, today)
  const prevReceipts = receipts(prevFrom, prevTo)
  const curLegs = legs(from, today)
  const prevLegs = legs(prevFrom, prevTo)
  const lt = leadTime(curLegs)
  const prevShared = shared.filter((r) => inPeriod(r.date, prevFrom, prevTo))

  const kpi: TowerData['kpi'] = {
    valueAtRisk: v.var,
    nilaiWaspada: v.waspada,
    batchesAtRisk: scopedBatches.filter((b) => b.status === 'merah' || b.status === 'hitam').length,
    batchesWaspada: scopedBatches.filter((b) => b.status === 'kuning').length,
    stockAccuracy: stockAccuracy(curCounts),
    stockAccuracyCounts: curCounts.length,
    damageReturnRate: damageReturnRate(curReceipts),
    avgLeadTimeHours: lt.avg,
    targetLeadTimeHours: lt.target,
    leadTimeTrips: lt.trips,
    demurrage: demurrage(from, today),
    demurrageSession: demo
      ? demurrageSavings(rejectionRows.filter((r) => r.scope === scope && matchWh(r.warehouseCode)))
      : { trucks: 0, rupiah: 0 },
    prev: {
      stockAccuracy: prevCounts.length ? stockAccuracy(prevCounts) : null,
      damageReturnRate: prevReceipts.length ? damageReturnRate(prevReceipts) : null,
      avgLeadTimeHours: prevLegs.length ? avgLeadTimeHours(prevLegs) : null,
      demurrage: prevReceipts.length || prevLegs.length || prevShared.length ? demurrageSavings(prevShared) : null,
    },
  }

  // ── grafik ───────────────────────────────────────────────────────────────────
  const leadTimeDaily: TowerData['leadTimeDaily'] = Array.from({ length: rangeDays }, (_, i) => {
    const date = addDays(from, i)
    const day = curLegs.filter((l) => l.arrivedDate === date)
    return { date, avgHours: day.length ? avgLeadTimeHours(day) : null, trips: day.length }
  })
  const scopedRoutes = routeRows.filter((r) => matchWh(r.warehouseCode))
  const curRoutes = routeSummary(curLegs, scopedRoutes)
  const meta = new Map(curRoutes.map((r) => [r.routeId, r]))
  const slowRoutes = slowestRoutes(curRoutes, 5).map((r) => ({
    routeId: r.routeId, label: meta.get(r.routeId)!.label, avgHours: r.avgHours, targetHours: r.targetHours,
    delayPct: r.delayPct, trips: meta.get(r.routeId)!.trips,
  }))

  // ── truk hari ini (scope-aware: shared ∪ sandbox) ────────────────────────────
  const trucksToday: TowerData['trucksToday'] = whRows.map((w) => {
    const rows = next7.filter((b) => b.warehouseCode === w.code && b.date === today)
    const slots = ([1, 2] as const).map((slot) => {
      const b = rows.find((r) => r.slot === slot)
      return { slot, window: SLOT_WINDOWS[slot], plate: b?.plate ?? null, status: (b?.status as BookingStatus) ?? null }
    })
    return { code: w.code, name: w.name, used: slots.filter((s) => s.plate !== null).length, capacity: MAX_TRUCKS_PER_DAY, slots }
  })

  // ── advisor ──────────────────────────────────────────────────────────────────
  const km = new Map(distRows.map((d) => [`${d.fromCode}|${d.toCode}`, Number(d.km)]))
  const stock = new Map<string, number>()
  for (const b of batches) {
    if (b.status === 'hitam') continue
    const k = `${b.warehouseCode}|${b.skuCode}`
    stock.set(k, (stock.get(k) ?? 0) + b.qtyCartons)
  }
  const advisorRoutes = routeSummary(legs(advisorFrom, today), scopedRoutes)
  const advisorInput: AdvisorInput = {
    today,
    warehouses: whRows,
    skus: skuRows.map((s) => ({ code: s.code, name: s.name, unitCostRp: s.unitCostRp })),
    batches: scopedBatches.map((b) => ({
      id: b.id, skuCode: b.skuCode, warehouseCode: b.warehouseCode, qtyCartons: b.qtyCartons, expiry: b.expiry, damaged: b.damaged,
    })),
    avgDailyDemand: demandRows.map((d) => ({ warehouseCode: d.warehouseCode, skuCode: d.skuCode, cartons: Number(d.cartons) })),
    stock: [...stock].map(([k, cartons]) => {
      const [warehouseCode, skuCode] = k.split('|')
      return { warehouseCode, skuCode, cartons }
    }),
    distanceKm: (a, b) => km.get(`${a}|${b}`) ?? km.get(`${b}|${a}`) ?? Number.POSITIVE_INFINITY,
    routes: advisorRoutes.map((r) => ({
      routeId: r.routeId, label: r.label, avgHours: r.avgHours, targetHours: r.targetHours, trips30d: r.trips, warehouseCode: r.warehouseCode,
      factoryName: factoryName.get(r.factoryCode) ?? r.factoryCode, factoryCity: factoryCity.get(r.factoryCode),
    })),
    zones: whRows.filter((w) => matchWh(w.code)).flatMap((w) => zonesByWh.get(w.code)!.map((z) => ({
      warehouseCode: w.code, zone: z.zone, status: z.status,
      batchValueRp: batches.filter((b) => b.warehouseCode === w.code && b.zone === z.zone).reduce((a, b) => a + b.valueRp, 0),
    }))),
    occupancyNext7: whRows.filter((w) => matchWh(w.code)).flatMap((w) => Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i)
      return { warehouseCode: w.code, date, used: next7.filter((b) => b.warehouseCode === w.code && b.date === date).length }
    })),
    cycleCounts: curCounts.map((c) => ({
      warehouseCode: c.warehouseCode, skuCode: c.skuCode, systemQty: c.systemQty, physicalQty: c.physicalQty,
    })),
    defrost: defrostRows,
  }
  const advice = buildAdvice(advisorInput)

  // ── suhu 24 jam ──────────────────────────────────────────────────────────────
  const hi = now.getTime()
  const lo = hi - DAY_MS
  const at = (date: string, min: number) => Date.parse(`${date}T${minutesLabel(min).replace('.', ':')}:00+07:00`)
  const days = [addDays(today, -1), today]
  const iso = (ms: number) => new Date(ms).toISOString()
  const temps24h: TowerData['temps24h'] = {
    from: iso(lo), to: iso(hi),
    warehouses: whRows.filter((w) => matchWh(w.code)).map((w) => ({
      code: w.code, name: w.name,
      unloading: days.flatMap((date) => UNLOADING_WINDOWS.flatMap((u) => {
        const s0 = at(date, u.start)
        const s1 = s0 + (u.end - u.start) * 60_000
        if (s1 <= lo || s0 >= hi) return []
        const booked = next7.some((b) => b.warehouseCode === w.code && b.date === date && b.slot === u.slot)
        return [{ start: iso(s0), end: iso(s1), window: SLOT_WINDOWS[u.slot], booked }]
      })),
      rooms: zonesByWh.get(w.code)!.map((z) => {
        const sched = defrostRows.filter((d) => d.warehouseCode === w.code && d.zone === z.zone)
        return {
          zone: z.zone, currentC: z.currentC, status: z.status,
          readings: recentTemps
            .filter((r) => r.warehouseCode === w.code && r.zone === z.zone)
            .map((r) => ({ ts: r.ts.toISOString(), c: Number(r.celsius) }))
            .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0)),
          defrost: days.flatMap((date) => sched.flatMap((d) => {
            const s0 = at(date, toMinutes(d.startTime))
            const s1 = s0 + d.minutes * 60_000
            return s1 <= lo || s0 >= hi ? [] : [{ start: iso(s0), end: iso(s1), time: minutesLabel(toMinutes(d.startTime)) }]
          })).sort((a, b) => (a.start < b.start ? -1 : 1)),
          clashTimes: clashTimes(sched),
        }
      }),
    })),
  }

  // ── jaringan kirim ───────────────────────────────────────────────────────────
  const curById = new Map(curRoutes.map((r) => [r.routeId, r]))
  const topMutasi = advice.find((a) => a.kind === 'mutasi' && a.toWarehouseCode)
  const network: TowerData['network'] = {
    factories: factoryRows,
    warehouses: whRows.map((w) => ({ code: w.code, name: w.name, city: w.city })),
    routes: scopedRoutes.map((r) => {
      const c = curById.get(r.id)
      return {
        id: r.id, factoryCode: r.factoryCode, warehouseCode: r.warehouseCode, km: r.km, targetHours: r.targetHours,
        avgHours: c ? c.avgHours : null, trips: c ? c.trips : 0,
      }
    }),
    lanes: whRows.flatMap((a, i) => whRows.slice(i + 1).flatMap((b) => {
      if (!matchWh(a.code) && !matchWh(b.code)) return []
      const d = km.get(`${a.code}|${b.code}`) ?? km.get(`${b.code}|${a.code}`)
      return d === undefined ? [] : [{ a: a.code, b: b.code, km: d }]
    })),
    advised: topMutasi ? { from: topMutasi.warehouseCode, to: topMutasi.toWarehouseCode!, batchId: topMutasi.batch?.id ?? '' } : null,
  }

  // ── log gate-in ──────────────────────────────────────────────────────────────
  const gateLog = await getGateLog({ scope, warehouse, rangeDays, today }, names)

  return {
    today,
    filters: { warehouse, rangeDays },
    period: { from, to: today, prevFrom, prevTo },
    warehouses: whRows,
    kpi, leadTimeDaily, slowRoutes, trucksToday, fefo, advice, temps24h, network, gateLog,
  }
}

/**
 * Semua baris Log Gate-In untuk filter dan scope pemanggil (rentang filter s/d horizon booking), nomor WA
 * selalu disamarkan. Dipakai dasbor (halaman pertama per tab) dan GET /api/gate-log ("Tampilkan 10 lagi").
 */
export async function getGateLog(
  args: Pick<TowerArgs, 'scope' | 'warehouse' | 'rangeDays' | 'today'>,
  names?: Map<string, string>,
): Promise<TowerData['gateLog']> {
  const { scope, warehouse, rangeDays, today } = args
  const demo = effectiveScope(scope) !== 'shared'
  const from = addDays(today, -(rangeDays - 1))
  const whNames = names ?? new Map(
    (await db.select({ code: t.warehouses.code, name: t.warehouses.name }).from(t.warehouses)).map((w) => [w.code, w.name]),
  )
  const logRows = await listBookings(scope, from, addDays(today, BOOKING_HORIZON_DAYS), warehouse === 'ALL' ? undefined : warehouse)
  return logRows
    .map((b) => {
      const slot = b.slot as 1 | 2
      return {
        id: b.id, warehouseCode: b.warehouseCode, warehouseName: whNames.get(b.warehouseCode) ?? b.warehouseCode,
        date: b.date, slot, slotWindow: SLOT_WINDOWS[slot], sjCode: b.sjCode, driverName: b.driverName,
        phoneMasked: maskedPhone(b.phone), plate: b.plate, gatePass: b.gatePass,
        photoTruckKey: b.photoTruckKey, photoDocKey: b.photoDocKey,
        status: b.status as BookingStatus, waStatus: b.waStatus, createdAt: b.createdAt.toISOString(),
        editable: demo ? b.scope === scope : true,
      }
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : rank(a.warehouseCode) - rank(b.warehouseCode) || a.slot - b.slot || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)))
}
