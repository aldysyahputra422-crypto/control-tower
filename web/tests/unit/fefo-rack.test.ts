import { describe, expect, it } from 'vitest'
import type { FefoStatus } from '@/lib/domain/fefo'
import {
  BAND_BINS, BAND_ORDER, BAND_SPAN, RULER_TICKS, bandList, binCenterX, dayToX, layoutRow, rackBin, rackSummary, weekList,
} from '@/lib/fefo-rack'

type B = {
  id: string; skuName: string; zone: 'chilled' | 'frozen'; qtyCartons: number; daysLeft: number; damaged: boolean
  status: FefoStatus; valueRp: number
}
const statusOf = (d: number, damaged = false): FefoStatus =>
  damaged || d <= 0 ? 'hitam' : d <= 30 ? 'merah' : d <= 90 ? 'kuning' : 'hijau'
let n = 0
const bt = (daysLeft: number, valueRp = 1_000_000, damaged = false, id?: string): B => ({
  id: id ?? `B-${String(++n).padStart(4, '0')}`, skuName: 'Yoghurt', zone: 'chilled', qtyCartons: 10, daysLeft, damaged,
  status: statusOf(daysLeft, damaged), valueRp,
})
const wh = (code: string, name: string, batches: B[]) => ({ code, name, batches })

describe('penggaris: hari → posisi x (0–1) pada rak bersama', () => {
  it('urutan pita kiri → kanan: Expired, Kritis, Waspada, Aman; pita bersambung tanpa celah', () => {
    expect(BAND_ORDER).toEqual(['hitam', 'merah', 'kuning', 'hijau'])
    expect(BAND_SPAN.hitam[0]).toBe(0)
    expect(BAND_SPAN.hijau[1]).toBe(1)
    for (let i = 1; i < BAND_ORDER.length; i++) expect(BAND_SPAN[BAND_ORDER[i]][0]).toBe(BAND_SPAN[BAND_ORDER[i - 1]][1])
  })
  it('batas pita jatuh tepat di 0, 30, 90 dan 365+', () => {
    expect(dayToX(0)).toBe(BAND_SPAN.merah[0])
    expect(dayToX(30)).toBeCloseTo(BAND_SPAN.kuning[0])
    expect(dayToX(90)).toBeCloseTo(BAND_SPAN.hijau[0])
    expect(dayToX(365)).toBeCloseTo(1)
    expect(dayToX(900)).toBeCloseTo(1) // 365+ dijepit di ujung kanan
    expect(dayToX(-12)).toBe(BAND_SPAN.merah[0]) // sudah lewat: tidak keluar dari penggaris
  })
  it('linier di dalam pita; dipadatkan setelah 90 hari (1 hari Aman lebih sempit daripada 1 hari Kritis)', () => {
    expect(dayToX(15)).toBeCloseTo((dayToX(0) + dayToX(30)) / 2)
    expect(dayToX(60)).toBeCloseTo((dayToX(30) + dayToX(90)) / 2)
    const perDayKritis = (dayToX(30) - dayToX(0)) / 30
    const perDayWaspada = (dayToX(90) - dayToX(30)) / 60
    const perDayAman = (dayToX(365) - dayToX(90)) / 275
    expect(perDayKritis).toBeGreaterThan(perDayWaspada)
    expect(perDayWaspada).toBeGreaterThan(perDayAman)
    expect(dayToX(7)).toBeGreaterThan(dayToX(0))
    expect(dayToX(7)).toBeLessThan(dayToX(30))
  })
  it('tanda penggaris 0 · 7 · 30 · 60 · 90 · 180 · 270 · 365+', () => {
    expect(RULER_TICKS.map((t) => t.label)).toEqual(['0', '7', '30', '60', '90', '180', '270', '365+'])
    expect(RULER_TICKS.map((t) => t.x)).toEqual(RULER_TICKS.map((t) => dayToX(t.day)))
  })
})

describe('kolom balok (bin) per pita', () => {
  it('Expired dan rusak satu kolom, tanpa melihat sisa hari', () => {
    expect(rackBin(bt(-5))).toEqual({ band: 'hitam', bin: 0 })
    expect(rackBin(bt(239, 1, true))).toEqual({ band: 'hitam', bin: 0 })
  })
  it('hari pertama dan terakhir tiap pita masuk kolom pertama dan terakhir', () => {
    expect(rackBin(bt(1))).toEqual({ band: 'merah', bin: 0 })
    expect(rackBin(bt(30))).toEqual({ band: 'merah', bin: BAND_BINS.merah - 1 })
    expect(rackBin(bt(31))).toEqual({ band: 'kuning', bin: 0 })
    expect(rackBin(bt(90))).toEqual({ band: 'kuning', bin: BAND_BINS.kuning - 1 })
    expect(rackBin(bt(91))).toEqual({ band: 'hijau', bin: 0 })
    expect(rackBin(bt(365))).toEqual({ band: 'hijau', bin: BAND_BINS.hijau - 1 })
    expect(rackBin(bt(720))).toEqual({ band: 'hijau', bin: BAND_BINS.hijau - 1 })
  })
  it('pusat kolom ada di dalam pitanya dan naik bersama nomor kolom', () => {
    for (const s of BAND_ORDER) {
      for (let i = 0; i < BAND_BINS[s]; i++) {
        const x = binCenterX(s, i)
        expect(x).toBeGreaterThan(BAND_SPAN[s][0])
        expect(x).toBeLessThan(BAND_SPAN[s][1])
        if (i > 0) expect(x).toBeGreaterThan(binCenterX(s, i - 1))
      }
    }
  })
})

describe('layoutRow: balok ditumpuk per kolom', () => {
  it('urut kiri → kanan, dan di satu kolom yang paling mendesak paling bawah (tumpukan 0)', () => {
    const a = bt(2, 1, false, 'B-0003')
    const b = bt(1, 1, false, 'B-0002')
    const c = bt(2, 1, false, 'B-0001')
    const e = bt(-4, 1, false, 'B-0009')
    const r = bt(40, 1, true, 'B-0010')
    const g = bt(200, 1, false, 'B-0011')
    const out = layoutRow([g, a, r, b, c, e])
    expect(out.map((o) => o.batch.id)).toEqual(['B-0009', 'B-0010', 'B-0002', 'B-0001', 'B-0003', 'B-0011'])
    const byId = new Map(out.map((o) => [o.batch.id, o]))
    // Expired: kedaluwarsa dulu, lalu rusak di atasnya
    expect(byId.get('B-0009')!.stack).toBe(0)
    expect(byId.get('B-0010')!.stack).toBe(1)
    // 1 hari, lalu 2 hari (id kecil dulu) → satu kolom yang sama
    expect(out.slice(2, 5).map((o) => o.bin)).toEqual([0, 0, 0])
    expect(out.slice(2, 5).map((o) => o.stack)).toEqual([0, 1, 2])
    expect(byId.get('B-0011')!.stack).toBe(0)
    expect(byId.get('B-0003')!.x).toBe(binCenterX('merah', 0))
  })
  it('tinggi tumpukan maksimum dilaporkan untuk tinggi rak', () => {
    const out = layoutRow([bt(1), bt(1), bt(1), bt(1), bt(100)])
    expect(Math.max(...out.map((o) => o.stack)) + 1).toBe(4)
  })
})

describe('rackSummary: jumlah batch dan Rp per gudang × status', () => {
  const fefo = [
    wh('KJY', 'Kejayan', [bt(-2, 5_000_000), bt(10, 20_000_000), bt(50, 7_000_000), bt(200, 9_000_000), bt(201, 1_000_000)]),
    wh('SDA', 'Sidoarjo', [bt(5, 40_000_000), bt(14, 2_000_000, true), bt(95, 3_000_000)]),
    wh('MJK', 'Mojokerto', []),
  ]
  const s = rackSummary(fefo)

  it('per gudang: count + Rp per pita, total batch, Value at Risk = Kritis + Expired', () => {
    const kjy = s.rows.find((r) => r.code === 'KJY')!
    expect(kjy.bands).toEqual({
      hitam: { count: 1, valueRp: 5_000_000 },
      merah: { count: 1, valueRp: 20_000_000 },
      kuning: { count: 1, valueRp: 7_000_000 },
      hijau: { count: 2, valueRp: 10_000_000 },
    })
    expect(kjy.batches).toBe(5)
    expect(kjy.valueAtRisk).toBe(25_000_000)
    const sda = s.rows.find((r) => r.code === 'SDA')!
    expect(sda.bands.hitam).toEqual({ count: 1, valueRp: 2_000_000 }) // rusak ikut Expired
    expect(sda.valueAtRisk).toBe(42_000_000)
  })
  it('baris diurutkan dari Value at Risk terbesar; gudang kosong tetap tampil dengan nol', () => {
    expect(s.rows.map((r) => r.code)).toEqual(['SDA', 'KJY', 'MJK'])
    expect(s.rows[2].bands.merah).toEqual({ count: 0, valueRp: 0 })
    expect(s.rows[2].valueAtRisk).toBe(0)
  })
  it('total per pita = jumlah semua gudang; total VaR = jumlah VaR gudang', () => {
    expect(s.totals.hitam).toEqual({ count: 2, valueRp: 7_000_000 })
    expect(s.totals.merah).toEqual({ count: 2, valueRp: 60_000_000 })
    expect(s.totals.kuning).toEqual({ count: 1, valueRp: 7_000_000 })
    expect(s.totals.hijau).toEqual({ count: 3, valueRp: 13_000_000 })
    expect(s.valueAtRisk).toBe(67_000_000)
    expect(s.batchesAtRisk).toBe(4)
    expect(s.batches).toBe(8)
    expect(s.valueAtRisk).toBe(s.rows.reduce((a, r) => a + r.valueAtRisk, 0))
  })
  it('VaR sama → urutan gudang tetap (stabil)', () => {
    const t = rackSummary([wh('KJY', 'Kejayan', [bt(3, 1)]), wh('SDA', 'Sidoarjo', [bt(4, 1)])])
    expect(t.rows.map((r) => r.code)).toEqual(['KJY', 'SDA'])
  })
})

describe('weekList: "Tangani minggu ini"', () => {
  const rows = [
    { ...bt(-3, 4_000_000, false, 'B-0100'), warehouseName: 'Kejayan' },
    { ...bt(60, 6_000_000, true, 'B-0101'), warehouseName: 'Sidoarjo' },
    { ...bt(7, 3_000_000, false, 'B-0102'), warehouseName: 'Sidoarjo' },
    { ...bt(1, 9_000_000, false, 'B-0103'), warehouseName: 'Surabaya' },
    { ...bt(7, 8_000_000, false, 'B-0104'), warehouseName: 'Kejayan' },
    { ...bt(8, 50_000_000, false, 'B-0105'), warehouseName: 'Kejayan' },
    { ...bt(30, 1_000_000, false, 'B-0106'), warehouseName: 'Kejayan' },
    { ...bt(45, 1_000_000, false, 'B-0107'), warehouseName: 'Kejayan' },
  ]

  it('ringkasan Expired/rusak: jumlah, Rp, kedaluwarsa vs rusak', () => {
    expect(weekList(rows).blocked).toEqual({ count: 2, valueRp: 10_000_000, expired: 1, damaged: 1 })
  })
  it('hanya Kritis ≤ 7 hari, urut sisa hari lalu Rp terbesar', () => {
    const w = weekList(rows)
    expect(w.urgent.map((b) => b.id)).toEqual(['B-0103', 'B-0104', 'B-0102'])
    expect(w.urgentValueRp).toBe(20_000_000)
    expect(w.shown).toEqual(w.urgent)
    expect(w.kritis.map((b) => b.id)).toEqual(['B-0103', 'B-0104', 'B-0102', 'B-0105', 'B-0106'])
    expect(w.rest).toBe(2)
  })
  it('maksimal 10 baris; sisanya dihitung di "Lihat semua"', () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ ...bt((i % 7) + 1, 1_000_000 + i), warehouseName: 'Kejayan' }))
    const w = weekList([...many, ...rows])
    expect(w.urgent).toHaveLength(17)
    expect(w.shown).toHaveLength(10)
    expect(w.shown.map((b) => b.daysLeft)).toEqual([...w.shown.map((b) => b.daysLeft)].sort((a, b) => a - b))
    expect(w.kritis).toHaveLength(19)
    expect(w.rest).toBe(9)
  })
  it('tanpa batch mendesak → daftar kosong, ringkasan nol', () => {
    const w = weekList([{ ...bt(200), warehouseName: 'Kejayan' }])
    expect(w.blocked).toEqual({ count: 0, valueRp: 0, expired: 0, damaged: 0 })
    expect(w.shown).toEqual([])
    expect(w.rest).toBe(0)
  })
})

describe('bandList: daftar batch satu gudang × pita (pengganti balok kecil)', () => {
  const rows = [
    { ...bt(60, 2_000_000, false, 'B-0201'), warehouseCode: 'SDA' },
    { ...bt(35, 1_000_000, false, 'B-0202'), warehouseCode: 'SDA' },
    { ...bt(35, 5_000_000, false, 'B-0200'), warehouseCode: 'SDA' },
    { ...bt(40, 1_000_000, false, 'B-0203'), warehouseCode: 'KJY' },
    { ...bt(10, 1_000_000, false, 'B-0204'), warehouseCode: 'SDA' },
    { ...bt(-3, 1_000_000, false, 'B-0205'), warehouseCode: 'SDA' },
    { ...bt(120, 1_000_000, true, 'B-0206'), warehouseCode: 'KJY' },
    { ...bt(-8, 1_000_000, false, 'B-0207'), warehouseCode: 'KJY' },
  ]
  it('hanya gudang dan pita itu, urut sisa hari lalu id', () => {
    expect(bandList(rows, 'SDA', 'kuning').map((b) => b.id)).toEqual(['B-0200', 'B-0202', 'B-0201'])
    expect(bandList(rows, 'SDA', 'merah').map((b) => b.id)).toEqual(['B-0204'])
    expect(bandList(rows, 'SDA', 'hijau')).toEqual([])
  })
  it('Expired: kedaluwarsa paling lama dulu, rusak dihitung 0 hari; null = semua gudang', () => {
    expect(bandList(rows, 'KJY', 'hitam').map((b) => b.id)).toEqual(['B-0207', 'B-0206'])
    expect(bandList(rows, null, 'hitam').map((b) => b.id)).toEqual(['B-0207', 'B-0205', 'B-0206'])
  })
  it('jumlahnya sama dengan rackSummary untuk baris itu', () => {
    const fefo = [wh('SDA', 'Sidoarjo', rows.filter((r) => r.warehouseCode === 'SDA'))]
    const s = rackSummary(fefo).rows[0]
    for (const st of BAND_ORDER) expect(bandList(rows, 'SDA', st)).toHaveLength(s.bands[st].count)
  })
})
