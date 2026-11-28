import { describe, expect, test } from 'vitest'
import { fefoStatus, valueAtRisk } from '@/lib/domain/fefo'
import {
  avgLeadTimeHours, damageReturnRate, demurrageSavings, slowestRoutes, stockAccuracy, zoneStatus,
} from '@/lib/domain/kpi'
import { maskPhone, normalizePhone, toChatId } from '@/lib/domain/phone'
import { gatePass } from '@/lib/domain/gatepass'
import { waAccepted, waRejected } from '@/lib/domain/templates'
import { findAlternatives } from '@/lib/domain/alternatives'
import { DEMURRAGE_COST_PER_NIGHT, SLOT_WINDOWS } from '@/lib/domain/constants'

const KM: Record<string, number> = {
  'KJY|SDA': 45, 'KJY|MJK': 65, 'KJY|SBY': 62, 'SDA|MJK': 40, 'SDA|SBY': 25, 'MJK|SBY': 50,
}
const kmFromSpec = (a: string, b: string) => (a === b ? 0 : (KM[`${a}|${b}`] ?? KM[`${b}|${a}`]))
const WH = ['KJY', 'SDA', 'MJK', 'SBY']

describe('constants', () => {
  test('nilai kunci', () => {
    expect(DEMURRAGE_COST_PER_NIGHT).toBe(750_000)
    expect(SLOT_WINDOWS[1]).toBe('08.00–11.00')
    expect(SLOT_WINDOWS[2]).toBe('13.00–16.00')
  })
})

describe('fefo', () => {
  test.each([
    ['2027-02-26', false, 'hijau'],
    ['2027-02-25', false, 'kuning'],
    ['2026-12-28', false, 'kuning'],
    ['2026-12-27', false, 'merah'],
    ['2026-11-28', false, 'merah'],
    ['2026-11-27', false, 'hitam'],
    ['2026-11-01', false, 'hitam'],
    ['2027-06-01', true, 'hitam'],
  ])('fefo %s rusak=%s → %s', (exp, dmg, want) =>
    expect(fefoStatus(exp, '2026-11-27', dmg as boolean)).toBe(want))

  test('valueAtRisk: merah+hitam vs kuning terpisah', () => {
    const b = (expiry: string, qty: number, unitCost: number, damaged = false) => ({ expiry, qty, unitCost, damaged })
    expect(valueAtRisk([
      b('2027-06-01', 100, 1000), b('2027-01-10', 10, 2000), b('2026-12-01', 5, 1000), b('2026-11-20', 2, 500),
      b('2027-06-01', 1, 300, true),
    ], '2026-11-27')).toEqual({ var: 5000 + 1000 + 300, waspada: 20000 })
  })
})

describe('kpi', () => {
  test('stockAccuracy', () => {
    expect(stockAccuracy([{ systemQty: 100, physicalQty: 98 }, { systemQty: 100, physicalQty: 101 }])).toBeCloseTo(0.985)
    expect(stockAccuracy([])).toBe(1)
  })
  test('damageReturnRate', () => {
    expect(damageReturnRate([{ received: 100, damaged: 2, returned: 1 }, { received: 100, damaged: 0, returned: 3 }])).toBeCloseTo(0.03)
    expect(damageReturnRate([])).toBe(0)
  })
  test('avgLeadTimeHours', () => {
    expect(avgLeadTimeHours([
      { departedAt: '2026-11-01T00:00:00Z', arrivedAt: '2026-11-01T04:00:00Z' },
      { departedAt: '2026-11-02T00:00:00Z', arrivedAt: '2026-11-02T06:00:00Z' },
    ])).toBe(5)
    expect(avgLeadTimeHours([])).toBe(0)
  })
  test('slowestRoutes urut delayPct desc, top n', () => {
    const rows = [
      { routeId: 'a', avgHours: 5, targetHours: 5 },
      { routeId: 'b', avgHours: 9, targetHours: 6 },
      { routeId: 'c', avgHours: 6, targetHours: 5 },
    ]
    const r = slowestRoutes(rows, 2)
    expect(r.map((x) => x.routeId)).toEqual(['b', 'c'])
    expect(r[0].delayPct).toBeCloseTo(0.5)
  })
  test('demurrage unik per plat×tanggal', () => {
    expect(demurrageSavings([
      { plate: 'L 1234 AB', date: '2026-11-20' }, { plate: 'L 1234 AB', date: '2026-11-20' }, { plate: 'W 9 X', date: '2026-11-20' },
    ])).toEqual({ trucks: 2, rupiah: 1_500_000 })
    expect(demurrageSavings([{ plate: 'L 1', date: '2026-11-20' }, { plate: 'L 1', date: '2026-11-21' }]).trucks).toBe(2)
  })
})

describe('zoneStatus', () => {
  const now = new Date('2026-11-27T12:00:00Z')
  const mk = (iso: string, celsius: number, zone = 'chilled') => ({ ts: iso, celsius, zone })
  const run = (n: number, startMin: number, celsius: number) =>
    Array.from({ length: n }, (_, i) => mk(new Date(now.getTime() - (startMin - i * 10) * 60000).toISOString(), celsius))

  test('3 berturut-turut → normal, 4 → menyimpang', () => {
    expect(zoneStatus(run(3, 60, 9.5), 'chilled', now)).toBe('normal')
    expect(zoneStatus(run(4, 60, 9.5), 'chilled', now)).toBe('menyimpang')
  })
  test('pembacaan normal memutus rangkaian', () => {
    const r = [...run(2, 80, 9.5), mk(new Date(now.getTime() - 50 * 60000).toISOString(), 5), ...run(2, 40, 9.5)]
    expect(zoneStatus(r, 'chilled', now)).toBe('normal')
  })
  test('frozen: > -18 menyimpang, -18 pas normal', () => {
    const f = (c: number) => run(4, 60, c).map((x) => ({ ...x, zone: 'frozen' }))
    expect(zoneStatus(f(-15), 'frozen', now)).toBe('menyimpang')
    expect(zoneStatus(f(-18), 'frozen', now)).toBe('normal')
  })
  test('zona lain diabaikan', () => {
    expect(zoneStatus(run(4, 60, 9.5), 'frozen', now)).toBe('normal')
  })
  test('rangkaian bertimestamp masa depan atau >24 jam diabaikan', () => {
    const future = Array.from({ length: 4 }, (_, i) => mk(new Date(now.getTime() + (10 + i * 10) * 60000).toISOString(), 12))
    const old = Array.from({ length: 4 }, (_, i) => mk(new Date(now.getTime() - (25 * 60 - i * 10) * 60000).toISOString(), 12))
    expect(zoneStatus(future, 'chilled', now)).toBe('normal')
    expect(zoneStatus(old, 'chilled', now)).toBe('normal')
  })
  test('urutan input diacak tetap diurutkan menurut ts', () => {
    expect(zoneStatus([...run(4, 60, 9.5)].reverse(), 'chilled', now)).toBe('menyimpang')
  })
})

describe('phone', () => {
  test('nomor', () => {
    expect(normalizePhone('0812-3456-6789')).toBe('6281234566789')
    expect(normalizePhone('+62 812 3456 6789')).toBe('6281234566789')
    expect(normalizePhone('6281234566789')).toBe('6281234566789')
    expect(normalizePhone('12345')).toBeNull()
    expect(normalizePhone('0712345678901')).toBeNull()
    expect(normalizePhone('')).toBeNull()
    expect(maskPhone('6281234566789')).toBe('0812****6789')
    expect(toChatId('6281234566789')).toBe('6281234566789@c.us')
  })
})

describe('gatePass', () => {
  test('format', () => expect(gatePass('SDA', '2026-12-02', 1)).toBe('GP-SDA-021226-1'))
  test('slot 2', () => expect(gatePass('KJY', '2027-01-09', 2)).toBe('GP-KJY-090127-2'))
})

describe('templates', () => {
  test('diterima persis spec §8', () => {
    expect(waAccepted({ nama: 'Budi', plat: 'L 1234 AB', gudang: 'Sidoarjo', tanggal: 'Rabu, 2 Des 2026', jam: '08.00–11.00', kode: 'GP-SDA-021226-1' })).toBe(
      [
        'Halo Pak Budi, pendaftaran truk L 1234 AB DITERIMA.',
        'Gudang: Sidoarjo',
        'Tanggal: Rabu, 2 Des 2026',
        'Jam bongkar: 08.00–11.00',
        'Kode Gate Pass: GP-SDA-021226-1',
        'Tunjukkan kode ini ke satpam saat masuk. Datang tepat waktu ya, Pak.',
      ].join('\n'))
  })
  test('ditolak persis spec §8', () => {
    expect(waRejected({ nama: 'Budi', gudang: 'Kejayan', tanggal: 'Jumat, 27 Nov 2026', alternatif: ['A', 'B'], link: 'https://x.test/checkin' })).toBe(
      [
        'Halo Pak Budi, mohon maaf, kuota truk di Kejayan tanggal Jumat, 27 Nov 2026 sudah PENUH (2/2).',
        'Truk tidak boleh menginap atau menunggu di area gudang.',
        'Slot yang masih kosong:',
        '1. A',
        '2. B',
        'Silakan daftar ulang di https://x.test/checkin. Terima kasih, Pak.',
      ].join('\n'))
  })
  test('ditolak tanpa alternatif: tidak ada daftar kosong, arahkan ke admin', () => {
    expect(waRejected({ nama: 'Budi', gudang: 'Kejayan', tanggal: 'Jumat, 27 Nov 2026', alternatif: [], link: 'https://x.test/checkin' })).toBe(
      [
        'Halo Pak Budi, mohon maaf, kuota truk di Kejayan tanggal Jumat, 27 Nov 2026 sudah PENUH (2/2).',
        'Truk tidak boleh menginap atau menunggu di area gudang.',
        'Belum ada slot kosong dalam 3 hari ke depan. Hubungi admin logistik.',
        'Silakan daftar ulang di https://x.test/checkin. Terima kasih, Pak.',
      ].join('\n'))
  })
})

describe('findAlternatives', () => {
  const base = { warehouseCode: 'KJY', date: '2026-11-27', today: '2026-11-27', warehouses: WH, distances: kmFromSpec }
  test('2 utama + 1 cadangan terdekat', () => {
    const occupied = new Set(['KJY|2026-11-27|1', 'KJY|2026-11-27|2', 'SDA|2026-11-27|1'])
    expect(findAlternatives({ ...base, occupied })).toEqual([
      { warehouseCode: 'KJY', date: '2026-11-28', slot: 1, kind: 'utama' },
      { warehouseCode: 'KJY', date: '2026-11-29', slot: 1, kind: 'utama' },
      { warehouseCode: 'SDA', date: '2026-11-27', slot: 2, kind: 'cadangan' },
    ])
  })
  test('tanpa cadangan: isi dengan utama ke-3', () => {
    const occupied = new Set(['SDA', 'MJK', 'SBY'].flatMap((w) => [`${w}|2026-11-27|1`, `${w}|2026-11-27|2`]))
    const r = findAlternatives({ ...base, occupied })
    expect(r.map((x) => x.date)).toEqual(['2026-11-28', '2026-11-29', '2026-11-30'])
    expect(r.every((x) => x.kind === 'utama')).toBe(true)
  })
  test('gudang cadangan dilewati bila penuh, urut jarak', () => {
    const occupied = new Set(['SDA|2026-11-27|1', 'SDA|2026-11-27|2'])
    const r = findAlternatives({ ...base, occupied })
    expect(r[2]).toEqual({ warehouseCode: 'SBY', date: '2026-11-27', slot: 1, kind: 'cadangan' })
  })
  test('batas today+14 (2026-12-11) tidak terlewati', () => {
    const r = findAlternatives({ ...base, date: '2026-12-10', occupied: new Set() })
    expect(r.filter((x) => x.kind === 'utama').map((x) => x.date)).toEqual(['2026-12-11'])
    expect(r.every((x) => x.date <= '2026-12-11')).toBe(true)
    expect(r).toHaveLength(2) // 1 utama + 1 cadangan; utama ke-3 tidak ada
  })
  test('utamaMaxDate memotong opsi utama, cadangan tetap', () => {
    const occupied = new Set(['KJY|2026-11-27|1', 'KJY|2026-11-27|2', 'KJY|2026-11-28|1', 'KJY|2026-11-28|2'])
    const r = findAlternatives({ ...base, occupied, utamaMaxDate: '2026-11-29' })
    expect(r.filter((x) => x.kind === 'utama').map((x) => x.date)).toEqual(['2026-11-29'])
    expect(r.find((x) => x.kind === 'cadangan')).toMatchObject({ date: '2026-11-27' })
  })
})
