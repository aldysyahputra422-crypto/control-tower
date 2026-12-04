import { describe, expect, test } from 'vitest'
import { adviceKey, buildAdvice, type Advice, type AdvisorInput } from '@/lib/domain/advisor'
import { addDays } from '@/lib/domain/dates'
import { CENTRAL_OFFICE, executorById, executorLabel, executorsFor } from '@/lib/domain/executors'
import { formatActionTime, handledCount, statusOf, stepsOf, type AdviceLogEntry } from '@/lib/advice/view'

const WAREHOUSES = [
  { code: 'KJY', name: 'Kejayan', city: 'Pasuruan' }, { code: 'SDA', name: 'Sidoarjo', city: 'Sidoarjo' },
  { code: 'MJK', name: 'Mojokerto', city: 'Mojokerto' }, { code: 'SBY', name: 'Surabaya', city: 'Surabaya' },
]

function input(today: string, over: Partial<AdvisorInput> = {}): AdvisorInput {
  return {
    today, warehouses: WAREHOUSES,
    skus: [{ code: 'YOG', name: 'Yoghurt Stroberi 200 ml', unitCostRp: 150_000 }],
    batches: [], avgDailyDemand: [], stock: [], distanceKm: () => 25,
    routes: [], zones: [], occupancyNext7: [], cycleCounts: [],
    ...over,
  }
}

const mutasiInput = (today: string) => input(today, {
  batches: [{ id: 'B-0078', skuCode: 'YOG', warehouseCode: 'SDA', qtyCartons: 300, expiry: '2026-12-20', damaged: false }],
  avgDailyDemand: [{ warehouseCode: 'SDA', skuCode: 'YOG', cartons: 5 }, { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 20 }],
  stock: [{ warehouseCode: 'SDA', skuCode: 'YOG', cartons: 300 }, { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 10 }],
})

describe('adviceKey', () => {
  test('mutasi: batch + asal > tujuan, sama walau angka berubah antarhari', () => {
    const d1 = buildAdvice(mutasiInput('2026-12-02'))
    const d2 = buildAdvice(mutasiInput('2026-12-04'))
    expect(d1[0].reason).not.toBe(d2[0].reason) // sisa umur (dan angka) berubah tiap hari
    expect(adviceKey(d1[0])).toBe('mutasi:B-0078:SDA>SBY')
    expect(adviceKey(d2[0])).toBe(adviceKey(d1[0]))
  })

  test('rute memakai id rute; suhu/defrost per ruang; kuota/akurasi per gudang', () => {
    const today = '2026-12-02'
    const a = buildAdvice(input(today, {
      routes: [{ routeId: 'GRS-KJY', label: 'x', avgHours: 6, targetHours: 4, trips30d: 20, warehouseCode: 'KJY', factoryName: 'Pabrik Gresik' }],
      zones: [{ warehouseCode: 'MJK', zone: 'frozen', status: 'menyimpang', batchValueRp: 1_000_000 }],
      occupancyNext7: Array.from({ length: 7 }, (_, i) => ({ warehouseCode: 'KJY', date: addDays(today, i), used: 2 })),
      cycleCounts: [{ warehouseCode: 'SDA', skuCode: 'YOG', systemQty: 100, physicalQty: 90 }],
    }))
    expect(a.map(adviceKey).sort()).toEqual(['akurasi:SDA', 'kuota:KJY', 'rute:GRS-KJY', 'suhu:MJK:frozen'])
    const defrost: Advice = { kind: 'defrost', warehouseCode: 'KJY', zone: 'frozen', title: 't', reason: 'r', impactRp: 1 }
    expect(adviceKey(defrost)).toBe('defrost:KJY:frozen')
  })
})

describe('pelaksana', () => {
  test('2–3 orang per saran, gudang yang sama; rute/kuota lewat kantor pusat', () => {
    const kinds = ['mutasi', 'suhu', 'defrost', 'akurasi', 'rute', 'kuota'] as const
    for (const kind of kinds) {
      for (const w of WAREHOUSES) {
        const list = executorsFor({ kind, warehouseCode: w.code })
        expect(list.length, `${kind} ${w.code}`).toBeGreaterThanOrEqual(2)
        expect(list.length).toBeLessThanOrEqual(3)
        expect(new Set(list.map((e) => e.id)).size).toBe(list.length)
        for (const e of list) expect(executorById(e.id)).toEqual(e)
      }
    }
    expect(executorsFor({ kind: 'mutasi', warehouseCode: 'SDA' }).map(executorLabel))
      .toEqual(['Rina, Admin Gudang Sidoarjo', 'Hendra, Kepala Gudang Sidoarjo'])
    expect(executorLabel(executorsFor({ kind: 'suhu', warehouseCode: 'MJK' })[0])).toBe('Fajar, Supervisor Cold Room Gudang Mojokerto')
    const rute = executorsFor({ kind: 'rute', warehouseCode: 'KJY' })
    expect(rute[0].place).toBe(CENTRAL_OFFICE)
    expect(executorLabel(rute[0])).toBe('Maya, Planner Transport Kantor Logistik Surabaya')
    expect(executorsFor({ kind: 'mutasi', warehouseCode: 'XXX' })).toEqual([])
  })
})

describe('tampilan log', () => {
  const e = (adviceKey: string, status: 'dikerjakan' | 'selesai', at: string): AdviceLogEntry =>
    ({ adviceKey, status, actor: 'SDA-admin', actorLabel: 'Rina, Admin Gudang Sidoarjo', at })
  const log = [e('a', 'selesai', '2026-12-04T03:00:00Z'), e('a', 'dikerjakan', '2026-12-04T02:12:00Z'), e('b', 'dikerjakan', '2026-12-04T02:30:00Z')]

  test('status dan langkah urut dikerjakan → selesai', () => {
    expect(statusOf(log, 'a')).toBe('selesai')
    expect(statusOf(log, 'b')).toBe('dikerjakan')
    expect(statusOf(log, 'c')).toBeNull()
    expect(stepsOf(log, 'a').map((x) => x.status)).toEqual(['dikerjakan', 'selesai'])
    expect(handledCount(log, ['a', 'b', 'c', 'd', 'e', 'f'])).toEqual({ handled: 2, done: 1, total: 6 })
  })

  test('jam WIB; hari lain diberi tanggal', () => {
    expect(formatActionTime('2026-12-04T02:12:00Z', '2026-12-04')).toBe('09.12 WIB')
    expect(formatActionTime('2026-12-03T02:12:00Z', '2026-12-04')).toBe('3 Des · 09.12 WIB')
  })
})
