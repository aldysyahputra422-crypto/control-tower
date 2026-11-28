import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { caseStudyNumbers } from '@/lib/case-study'
import * as copy from '@/lib/case-study-copy'
import type { TowerData } from '@/lib/queries/tower'

const batch = (valueRp: number) => ({
  id: 'B', skuCode: 'S', skuName: 'S', zone: 'chilled' as const, qtyCartons: 1, unitCostRp: valueRp,
  expiry: '2026-12-01', daysLeft: 3, damaged: false, status: 'merah' as const, valueRp,
})

const data = {
  filters: { warehouse: 'ALL', rangeDays: 30 },
  warehouses: [{ code: 'KJY', name: 'Kejayan' }, { code: 'SDA', name: 'Sidoarjo' }],
  kpi: { valueAtRisk: 840_300_000, batchesAtRisk: 50, stockAccuracy: 0.986, demurrage: { trucks: 31, rupiah: 23_250_000 } },
  fefo: [{ batches: [batch(5_000_000_000)] }, { batches: [batch(843_697_000)] }],
  slowRoutes: [
    { routeId: 'GRS-KJY', label: 'Pabrik Gresik → Kejayan', avgHours: 7.6, targetHours: 3.6, delayPct: 1.1, trips: 10 },
    { routeId: 'PDN-SBY', label: 'Pabrik Pandaan → Surabaya', avgHours: 4.7, targetHours: 2.75, delayPct: 0.69, trips: 13 },
    { routeId: 'GRS-MJK', label: 'Pabrik Gresik → Mojokerto', avgHours: 3.3, targetHours: 2.9, delayPct: 0.14, trips: 9 },
  ],
  advice: [
    { kind: 'mutasi', title: 'Pindahkan A', reason: 'r1', impactRp: 9, warehouseCode: 'KJY' },
    { kind: 'akurasi', title: 'Cycle count', reason: 'r2', impactRp: 8, warehouseCode: 'SDA' },
    { kind: 'rute', title: 'Rute', reason: 'r3', impactRp: 7, warehouseCode: 'KJY' },
    { kind: 'kuota', title: 'Kuota', reason: 'r4', impactRp: 6, warehouseCode: 'KJY' },
  ],
} as unknown as TowerData

describe('caseStudyNumbers', () => {
  const n = caseStudyNumbers(data, 8)

  it('meneruskan angka dasbor apa adanya', () => {
    expect(n.valueAtRisk).toBe(840_300_000)
    expect(n.demurrage).toEqual({ trucks: 31, rupiah: 23_250_000 })
    expect(n.stockValue).toBe(5_843_697_000)
    expect(n.rangeDays).toBe(30)
  })

  it('rute lambat = di atas ambang Advisor (+20%), gudang akurasi rendah dari kartu Advisor', () => {
    expect(n.slowRoutes.map((r) => r.label)).toEqual(['Pabrik Gresik → Kejayan', 'Pabrik Pandaan → Surabaya'])
    expect(n.lowAccuracy).toEqual(['Sidoarjo'])
    expect(n.topAdvice.map((a) => a.title)).toEqual(['Pindahkan A', 'Cycle count', 'Rute'])
  })

  it('kalimat dampak memakai angka hidup dan format dasbor', () => {
    expect(copy.IMPACT.var.detail(n)).toContain('50 batch')
    expect(copy.IMPACT.var.detail(n)).toContain('14,4% dari nilai stok Rp 5,84 M')
    expect(copy.IMPACT.demurrage.detail(n)).toBe('31 truk ditolak sistem dalam 30 hari × Rp\u00a0750.000/malam (asumsi biaya menginap).')
    expect(copy.IMPACT.accuracy.detail(n)).toContain('Sidoarjo di bawah target')
    expect(copy.IMPACT.accuracy.detail({ ...n, lowAccuracy: [] })).toContain('Semua gudang mencapai target')
    expect(copy.IMPACT.routes.value(n)).toBe('2 dari 8')
    expect(copy.IMPACT.routes.line(n.slowRoutes[0])).toBe('Gresik → Kejayan: 7,6 jam vs target 3,6 jam (110,0% lebih lambat)')
  })
})

describe('teks studi kasus', () => {
  const all = JSON.stringify(copy)

  it('tanpa teks templat, emoji, atau klaim AI', () => {
    expect(all).not.toMatch(/lorem|welcome|AI insight/i)
    expect(all).not.toMatch(/\p{Extended_Pictographic}/u)
  })

  it('atribusi DataCo lengkap dengan lisensi dan sumber asli', () => {
    expect(copy.ATTRIBUTION.citation).toContain('DataCo SMART SUPPLY CHAIN FOR BIG DATA ANALYSIS')
    expect(copy.ATTRIBUTION.license).toBe('CC BY 4.0')
    expect(copy.ATTRIBUTION.datasetUrl).toBe('https://data.mendeley.com/datasets/8gx2fvg2k6/5')
  })

  it('VIDEO_READY sama dengan keberadaan public/demo-wa.mp4 (flag dan file tidak boleh beda)', () => {
    expect(copy.VIDEO_READY).toBe(existsSync(path.resolve(import.meta.dirname, '../../public', copy.VIDEO.src.slice(1))))
  })

  it('tabel asal data: hanya dua baris asli', () => {
    expect(copy.PROVENANCE.rows.filter((r) => r.real).map((r) => r.data)).toEqual(['Pola keterlambatan pengiriman', 'Pola pesanan per hari'])
  })
})
