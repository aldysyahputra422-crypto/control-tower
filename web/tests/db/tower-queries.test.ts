import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import path from 'node:path'
import { and, desc, eq, lte } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { loadSeed } from '@/lib/db/seed'
import * as t from '@/lib/db/schema'
import { createBooking, type BookingInput } from '@/lib/booking/service'
import { getTowerData } from '@/lib/queries/tower'
import { DEMURRAGE_COST_PER_NIGHT } from '@/lib/domain/constants'

const SEED = path.resolve(__dirname, '../../../pipeline/out/seed')
const TODAY = '2026-11-27'
const NOW = new Date('2026-11-27T12:00:00+07:00')
const S1 = '11111111-1111-4111-8111-111111111111'
const S2 = '22222222-2222-4222-8222-222222222222'

const base = { scope: 'shared', warehouse: 'ALL' as const, rangeDays: 30 as const, today: TODAY, now: NOW }

async function demoSj(wh: string) {
  const [r] = await db.select().from(t.shipments).where(and(eq(t.shipments.demo, true), eq(t.shipments.warehouseCode, wh)))
  return r.sjCode
}
const input = (over: Partial<BookingInput>): BookingInput => ({
  driverName: 'Budi Santoso', phone: '0812-3456-6789', warehouseCode: 'SDA', date: TODAY,
  plate: 'L 1234 XY', sjCode: 'SJ-X', photoTruckKey: 'p-x-truck.jpg', ...over,
})

const prevDemo = process.env.DEMO_MODE
const restoreDemo = () => {
  if (prevDemo === undefined) delete process.env.DEMO_MODE
  else process.env.DEMO_MODE = prevDemo
}

describe('getTowerData (baca saja)', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL).toMatch(/control_tower_test/)
    delete process.env.DEMO_MODE
    await loadSeed(SEED, TODAY)
  })
  afterEach(restoreDemo)

  it('KPI mengikuti filter gudang', async () => {
    const all = await getTowerData({ scope: 'shared', warehouse: 'ALL', rangeDays: 30, today: TODAY })
    const sda = await getTowerData({ scope: 'shared', warehouse: 'SDA', rangeDays: 30, today: TODAY })
    expect(sda.kpi.stockAccuracy).toBeLessThan(0.98)
    expect(sda.kpi.valueAtRisk).toBeLessThan(all.kpi.valueAtRisk)
    expect(sda.kpi.stockAccuracy).not.toBe(all.kpi.stockAccuracy)
    expect(sda.filters).toEqual({ warehouse: 'SDA', rangeDays: 30 })
  })

  it('angka KPI masuk akal dan konsisten dengan data FEFO', async () => {
    const d = await getTowerData(base)
    expect(d.kpi.valueAtRisk).toBeGreaterThan(0)
    expect(d.kpi.nilaiWaspada).toBeGreaterThan(0)
    expect(d.kpi.stockAccuracy).toBeGreaterThan(0.9)
    expect(d.kpi.stockAccuracy).toBeLessThanOrEqual(1)
    expect(d.kpi.damageReturnRate).toBeGreaterThan(0)
    expect(d.kpi.damageReturnRate).toBeLessThan(0.2)
    expect(d.kpi.avgLeadTimeHours).toBeGreaterThan(1)
    expect(d.kpi.targetLeadTimeHours).toBeGreaterThan(1)
    // VaR = Σ nilai batch merah+hitam di matriks FEFO
    const fromMatrix = d.fefo.flatMap((w) => w.batches)
      .filter((b) => b.status === 'merah' || b.status === 'hitam')
      .reduce((a, b) => a + b.valueRp, 0)
    expect(d.kpi.valueAtRisk).toBe(fromMatrix)
    expect(d.fefo.map((w) => w.code)).toEqual(['KJY', 'SDA', 'MJK', 'SBY'])
  })

  it('rentang 30 hari: periode sebelumnya tanpa data → prev null; rentang 7 → prev terisi', async () => {
    const d30 = await getTowerData(base)
    expect(d30.kpi.prev.stockAccuracy).toBeNull()
    expect(d30.kpi.prev.avgLeadTimeHours).toBeNull()
    const d7 = await getTowerData({ ...base, rangeDays: 7 })
    expect(d7.kpi.prev.avgLeadTimeHours).not.toBeNull()
    expect(d7.kpi.prev.damageReturnRate).not.toBeNull()
    expect(d7.kpi.prev).not.toHaveProperty('valueAtRisk') // snapshot stok: tanpa pembanding
    expect(d7.kpi.prev.demurrage).not.toBeNull()
  })

  it('leadTimeDaily: satu titik per hari di rentang, terakhir = hari ini', async () => {
    for (const rangeDays of [7, 14, 30] as const) {
      const d = await getTowerData({ ...base, rangeDays })
      expect(d.leadTimeDaily).toHaveLength(rangeDays)
      expect(d.leadTimeDaily.at(-1)!.date).toBe(TODAY)
      expect(d.leadTimeDaily[0].date < d.leadTimeDaily[1].date).toBe(true)
    }
    const d = await getTowerData(base)
    const withData = d.leadTimeDaily.filter((p) => p.avgHours !== null)
    expect(withData.length).toBeGreaterThan(10)
    const trips = d.leadTimeDaily.reduce((a, p) => a + p.trips, 0)
    const weighted = d.leadTimeDaily.reduce((a, p) => a + (p.avgHours ?? 0) * p.trips, 0) / trips
    expect(weighted).toBeCloseTo(d.kpi.avgLeadTimeHours, 6)
  })

  it('slowRoutes: maks. 5, urut keterlambatan, label pabrik → gudang', async () => {
    const d = await getTowerData(base)
    expect(d.slowRoutes.length).toBe(5)
    for (let i = 1; i < d.slowRoutes.length; i++) {
      expect(d.slowRoutes[i - 1].delayPct).toBeGreaterThanOrEqual(d.slowRoutes[i].delayPct)
    }
    expect(d.slowRoutes[0].label).toMatch(/^Pabrik (Pandaan|Gresik) → (Kejayan|Sidoarjo|Mojokerto|Surabaya)$/)
    const sda = await getTowerData({ ...base, warehouse: 'SDA' })
    expect(sda.slowRoutes.map((r) => r.routeId).sort()).toEqual(['GRS-SDA', 'PDN-SDA'])
  })

  it('demurrage dari riwayat seed dalam rentang', async () => {
    const d = await getTowerData(base)
    expect(d.kpi.demurrage.trucks).toBeGreaterThan(0)
    expect(d.kpi.demurrage.rupiah).toBe(d.kpi.demurrage.trucks * DEMURRAGE_COST_PER_NIGHT)
    expect(d.kpi.demurrageSession).toEqual({ trucks: 0, rupiah: 0 })
    const d7 = await getTowerData({ ...base, rangeDays: 7 })
    expect(d7.kpi.demurrage.trucks).toBeLessThanOrEqual(d.kpi.demurrage.trucks)
  })

  it('trucksToday: 4 gudang, terisi per slot', async () => {
    const d = await getTowerData(base)
    expect(d.trucksToday.map((w) => w.code)).toEqual(['KJY', 'SDA', 'MJK', 'SBY'])
    const kjy = d.trucksToday.find((w) => w.code === 'KJY')!
    expect(kjy).toMatchObject({ name: 'Kejayan', used: 2, capacity: 2 })
    expect(kjy.slots.map((s) => s.slot)).toEqual([1, 2])
    expect(kjy.slots.every((s) => s.plate !== null)).toBe(true)
    const sda = d.trucksToday.find((w) => w.code === 'SDA')!
    expect(sda.used).toBe(1)
  })

  it('fefo: suhu terkini per zona, status, sisa hari, filter gudang', async () => {
    const d = await getTowerData({ ...base, warehouse: 'MJK' })
    expect(d.fefo.map((w) => w.code)).toEqual(['MJK'])
    const w = d.fefo[0]
    expect(w.zones.map((z) => z.zone)).toEqual(['chilled', 'frozen'])
    for (const z of w.zones) {
      const [latest] = await db.select().from(t.temperatureReadings)
        .where(and(eq(t.temperatureReadings.warehouseCode, 'MJK'), eq(t.temperatureReadings.zone, z.zone),
          lte(t.temperatureReadings.ts, NOW)))
        .orderBy(desc(t.temperatureReadings.ts)).limit(1)
      expect(z.currentC).toBe(Number(latest.celsius))
      expect(z.readingAt).toBe(latest.ts.toISOString())
      expect(['normal', 'menyimpang']).toContain(z.status)
    }
    const b = w.batches[0]
    expect(b).toHaveProperty('daysLeft')
    expect(b.valueRp).toBe(b.qtyCartons * b.unitCostRp)
    for (let i = 1; i < w.batches.length; i++) expect(w.batches[i - 1].expiry <= w.batches[i].expiry).toBe(true)
  })

  it('suhu 24 jam: bacaan tiap 10 menit s/d now, defrost Kejayan bentrok dengan jam bongkar', async () => {
    const d = await getTowerData(base)
    expect(d.temps24h.to).toBe(NOW.toISOString())
    expect(d.temps24h.warehouses.map((w) => w.code)).toEqual(['KJY', 'SDA', 'MJK', 'SBY'])
    for (const w of d.temps24h.warehouses) {
      for (const r of w.rooms) {
        expect(r.readings.length).toBeGreaterThanOrEqual(140)
        expect(r.readings.every((x) => x.ts <= NOW.toISOString())).toBe(true)
      }
    }
    const kjy = d.temps24h.warehouses[0]
    expect(kjy.rooms.find((r) => r.zone === 'frozen')!.clashTimes).toEqual(['09.30', '14.00'])
    expect(d.temps24h.warehouses.flatMap((w) => w.rooms).filter((r) => r.clashTimes.length)).toHaveLength(1)
    // jam bongkar hari ini 08–11 dan kemarin 13–16 masuk sumbu (now 12.00)
    expect(kjy.unloading.map((u) => u.window).sort()).toEqual(['08.00–11.00', '13.00–16.00'])
    const adv = d.advice.find((a) => a.kind === 'defrost')!
    expect(adv.title).toBe('Geser defrost ruang frozen Gudang Kejayan 09.30 → 11.30')
    const sda = await getTowerData({ ...base, warehouse: 'SDA' })
    expect(sda.temps24h.warehouses.map((w) => w.code)).toEqual(['SDA'])
    expect(sda.advice.some((a) => a.kind === 'defrost')).toBe(false)
  })

  it('advice: maks. 6, urut dampak, ikut filter gudang', async () => {
    const all = await getTowerData(base)
    expect(all.advice.length).toBeGreaterThan(0)
    expect(all.advice.length).toBeLessThanOrEqual(6)
    for (let i = 1; i < all.advice.length; i++) expect(all.advice[i - 1].impactRp).toBeGreaterThanOrEqual(all.advice[i].impactRp)
    const sda = await getTowerData({ ...base, warehouse: 'SDA' })
    expect(sda.advice.length).toBeGreaterThan(0)
    expect(sda.advice.every((a) => a.warehouseCode === 'SDA')).toBe(true)
    expect(sda.advice.some((a) => a.kind === 'akurasi')).toBe(true) // akurasi SDA < 98%
  })

  it('network: 2 pabrik, 4 gudang, 8 rute, 6 jalur; filter gudang menyaring rute & jalur', async () => {
    const d = await getTowerData(base)
    expect(d.network.factories.map((f) => f.code).sort()).toEqual(['GRS', 'PDN'])
    expect(d.network.warehouses.map((w) => w.city)).toEqual(['Pasuruan', 'Sidoarjo', 'Mojokerto', 'Surabaya'])
    expect(d.network.routes).toHaveLength(8)
    expect(d.network.lanes).toHaveLength(6)
    expect(d.network.lanes.find((l) => [l.a, l.b].sort().join() === 'SBY,SDA')?.km).toBe(25)
    const m = d.advice.find((a) => a.kind === 'mutasi')
    if (m) {
      expect(d.network.advised).toMatchObject({ from: m.warehouseCode, to: m.toWarehouseCode })
      expect(m.path).toMatch(/^Gudang .+ \(.+\) → Gudang .+ \(.+\) · ±\d+ km · ±\d+ jam$/)
    }
    const sda = await getTowerData({ ...base, warehouse: 'SDA' })
    expect(sda.network.routes.every((r) => r.warehouseCode === 'SDA')).toBe(true)
    expect(sda.network.lanes.every((l) => l.a === 'SDA' || l.b === 'SDA')).toBe(true)
    expect(sda.network.lanes).toHaveLength(3)
  })

  it('gateLog: rentang, nomor disamarkan, non-demo selalu editable', async () => {
    const d = await getTowerData({ ...base, rangeDays: 7 })
    expect(d.gateLog.length).toBeGreaterThan(0)
    for (const g of d.gateLog) {
      expect(g.date >= '2026-11-21').toBe(true)
      expect(g.phoneMasked).toMatch(/^08\d{2}\*{4}\d{4}$/)
      expect(g.editable).toBe(true)
      expect(g).not.toHaveProperty('phone')
    }
  })
})

describe('getTowerData (mengubah data)', () => {
  beforeEach(async () => {
    delete process.env.DEMO_MODE
    await loadSeed(SEED, TODAY)
  })
  afterEach(restoreDemo)

  it('demurrage dari riwayat seed, tidak berubah oleh penolakan sesi demo', async () => {
    process.env.DEMO_MODE = 'true'
    const before = await getTowerData({ ...base, scope: S1 })
    expect(before.kpi.demurrageSession).toEqual({ trucks: 0, rupiah: 0 })
    // KJY hari ini 2/2 → ditolak di scope s1
    const r = await createBooking(input({ warehouseCode: 'KJY', sjCode: await demoSj('KJY'), plate: 'N 99 ZZ' }), { scope: S1, today: TODAY })
    expect(r.result).toBe('rejected_quota')
    const after = await getTowerData({ ...base, scope: S1 })
    expect(after.kpi.demurrage).toEqual(before.kpi.demurrage)
    expect(after.kpi.demurrageSession).toEqual({ trucks: 1, rupiah: DEMURRAGE_COST_PER_NIGHT })
    // pengunjung lain tidak melihat penolakan s1
    const other = await getTowerData({ ...base, scope: S2 })
    expect(other.kpi.demurrageSession).toEqual({ trucks: 0, rupiah: 0 })
    // filter gudang lain → 0
    const mjk = await getTowerData({ ...base, scope: S1, warehouse: 'MJK' })
    expect(mjk.kpi.demurrageSession.trucks).toBe(0)
  })

  it('non-demo: demurrageSession selalu nol', async () => {
    const d = await getTowerData({ ...base, scope: S1 })
    expect(d.kpi.demurrageSession).toEqual({ trucks: 0, rupiah: 0 })
  })

  it('booking sandbox hanya muncul di trucksToday & gateLog untuk scope-nya', async () => {
    process.env.DEMO_MODE = 'true'
    const r = await createBooking(input({ warehouseCode: 'SDA', sjCode: await demoSj('SDA') }), { scope: S1, today: TODAY })
    expect(r.result).toBe('accepted')

    const mine = await getTowerData({ ...base, scope: S1 })
    const theirs = await getTowerData({ ...base, scope: S2 })
    expect(mine.trucksToday.find((w) => w.code === 'SDA')!.used).toBe(2)
    expect(theirs.trucksToday.find((w) => w.code === 'SDA')!.used).toBe(1)

    const row = mine.gateLog.find((g) => g.plate === 'L 1234 XY')!
    expect(row).toMatchObject({
      warehouseCode: 'SDA', warehouseName: 'Sidoarjo', date: TODAY, slot: 2, status: 'terjadwal',
      waStatus: 'pratinjau', phoneMasked: '0812****6789', photoTruckKey: 'p-x-truck.jpg', photoDocKey: null,
      editable: true, gatePass: 'GP-SDA-271126-2',
    })
    expect(theirs.gateLog.some((g) => g.id === row.id)).toBe(false)
    // baris seed bersama terlihat tapi tidak bisa diubah pengunjung demo
    const shared = mine.gateLog.find((g) => g.id !== row.id)!
    expect(shared.editable).toBe(false)
    expect(shared.phoneMasked).toMatch(/^08\d{2}\*{4}\d{4}$/)
  })

  it('lead time: perjalanan yang tiba hari ini tapi setelah `now` belum dihitung', async () => {
    const before = await getTowerData({ ...base })
    const [route] = await db.select().from(t.routes).limit(1)
    await db.insert(t.shipments).values({
      sjCode: 'SJ-TEST-LATER', factoryCode: route.factoryCode, warehouseCode: route.warehouseCode, routeId: route.id,
      plannedDate: TODAY, departedAt: new Date(NOW.getTime() - 3 * 3_600_000), arrivedAt: new Date(NOW.getTime() + 2 * 3_600_000),
      targetHours: route.targetHours,
    })
    const after = await getTowerData({ ...base })
    expect(after.kpi.leadTimeTrips).toBe(before.kpi.leadTimeTrips)
    expect(after.leadTimeDaily.at(-1)).toEqual(before.leadTimeDaily.at(-1))
    // setelah now melewati jam tiba → ikut terhitung
    const later = await getTowerData({ ...base, now: new Date(NOW.getTime() + 2 * 3_600_000) })
    expect(later.kpi.leadTimeTrips).toBe(before.kpi.leadTimeTrips + 1)
  })

  it('pembacaan suhu setelah `now` diabaikan', async () => {
    const before = await getTowerData({ ...base, warehouse: 'SBY' })
    const frozenBefore = before.fefo[0].zones.find((z) => z.zone === 'frozen')!
    // 5 pembacaan menyimpang tepat setelah now: tidak boleh mengubah suhu terkini maupun status
    for (let i = 1; i <= 5; i++) {
      await db.insert(t.temperatureReadings).values({
        warehouseCode: 'SBY', zone: 'frozen', ts: new Date(NOW.getTime() + i * 60_000), celsius: '12.5',
      })
    }
    const after = await getTowerData({ ...base, warehouse: 'SBY' })
    const frozenAfter = after.fefo[0].zones.find((z) => z.zone === 'frozen')!
    expect(frozenAfter.currentC).toBe(frozenBefore.currentC)
    expect(frozenAfter.readingAt).toBe(frozenBefore.readingAt)
    expect(frozenAfter.status).toBe(frozenBefore.status)
    // begitu now melewati pembacaan itu, semuanya ikut terhitung (ts <= now)
    const later = await getTowerData({ ...base, warehouse: 'SBY', now: new Date(NOW.getTime() + 5 * 60_000) })
    const z = later.fefo[0].zones.find((x) => x.zone === 'frozen')!
    expect(z.currentC).toBe(12.5)
    expect(z.status).toBe('menyimpang')
  })
})
