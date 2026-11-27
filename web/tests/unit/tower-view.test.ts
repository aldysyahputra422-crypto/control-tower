import { describe, expect, it } from 'vitest'
import {
  FEFO_META, ADVICE_KIND, BOOKING_STATUS, WA_STATUS, batchAriaLabel, batchTag, batchWord, daysLeftStamp, formatCelsius,
  nextActions, splitGateLog, tempNote, zoneLine, zoneTarget,
} from '@/lib/tower-view'

const b = (over: Partial<Parameters<typeof batchAriaLabel>[0]> = {}) => ({
  id: 'B-0412', skuName: 'Yoghurt Stroberi 200 ml', qtyCartons: 120, daysLeft: 18, damaged: false,
  status: 'merah' as const, valueRp: 18_000_000, ...over,
})

describe('FEFO_META', () => {
  it('kata, aturan, dan tindakan per pita (tanpa bentuk glyph; posisi + kata + arsiran membawa arti)', () => {
    expect(FEFO_META.hijau).toEqual({ word: 'Aman', rule: 'lebih dari 90 hari', action: 'Kirim normal', count: 'batch aman' })
    expect(FEFO_META.kuning).toEqual({ word: 'Waspada', rule: '31–90 hari lagi', action: 'Keluarkan lebih dulu', count: 'batch waspada' })
    expect(FEFO_META.merah).toEqual({ word: 'Kritis', rule: '1–30 hari lagi', action: 'Mutasi atau clearance', count: 'batch kritis' })
    expect(FEFO_META.hitam).toEqual({ word: 'Expired', rule: '≤ 0 hari atau rusak', action: 'Blokir, karantina', count: 'batch expired' })
  })
})

describe('stempel "hari lagi"', () => {
  it('angka sisa hari + satuan; kedaluwarsa = EXP; rusak = Rusak', () => {
    expect(daysLeftStamp(b({ daysLeft: 2 }))).toEqual({ figure: '2', unit: 'hari lagi', short: 'hari' })
    expect(daysLeftStamp(b({ daysLeft: 1 }))).toEqual({ figure: '1', unit: 'hari lagi', short: 'hari' })
    expect(daysLeftStamp(b({ status: 'hitam', daysLeft: 0 }))).toEqual({ figure: 'EXP', unit: 'hari ini', short: 'hari ini' })
    expect(daysLeftStamp(b({ status: 'hitam', daysLeft: -5 }))).toEqual({ figure: 'EXP', unit: '5 hari lalu', short: '5 hr lalu' })
    expect(daysLeftStamp(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toEqual({ figure: 'Rusak', unit: 'karantina', short: 'karantina' })
  })
  it('label status singkat untuk callout', () => {
    expect(batchTag(b({ daysLeft: 2 }))).toBe('Kritis · 2 hari lagi')
    expect(batchTag(b({ status: 'hijau', daysLeft: 120 }))).toBe('Aman · 120 hari lagi')
    expect(batchTag(b({ status: 'hitam', daysLeft: -5 }))).toBe('Expired · 5 hari lalu')
    expect(batchTag(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toBe('Karantina · rusak')
  })
})

describe('balok batch', () => {
  it('kata status per batch membedakan Expired dan Karantina', () => {
    expect(batchWord(b())).toBe('Kritis')
    expect(batchWord(b({ status: 'hitam', daysLeft: 0 }))).toBe('Expired')
    expect(batchWord(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toBe('Karantina')
  })
  it('aria-label lengkap', () => {
    expect(batchAriaLabel(b())).toBe('Batch B-0412, Yoghurt Stroberi 200 ml, 120 karton, sisa 18 hari, Kritis, Rp 18,0 jt')
    expect(batchAriaLabel(b({ status: 'hitam', daysLeft: -5, valueRp: 6_912_000 })))
      .toBe('Batch B-0412, Yoghurt Stroberi 200 ml, 120 karton, sisa 0 hari (kedaluwarsa 5 hari lalu), Expired, Rp 6,9 jt')
    expect(batchAriaLabel(b({ status: 'hitam', daysLeft: 0 }))).toContain('sisa 0 hari (kedaluwarsa hari ini), Expired')
    expect(batchAriaLabel(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toContain('rusak, Karantina')
  })
})

describe('suhu', () => {
  it('format °C dengan koma dan tanda minus asli', () => {
    expect(formatCelsius(4.2)).toBe('4,2 °C')
    expect(formatCelsius(-15.8)).toBe('−15,8 °C')
    expect(formatCelsius(-20)).toBe('−20,0 °C')
    expect(formatCelsius(null)).toBe('—')
  })
  it('target per zona dan baris ringkas', () => {
    expect(zoneTarget('chilled')).toBe('target 2–8 °C')
    expect(zoneTarget('frozen')).toBe('target ≤ −18 °C')
    expect(zoneLine({ zone: 'chilled', currentC: 4.2, status: 'normal' })).toBe('Chilled 4,2 °C · Normal')
    expect(zoneLine({ zone: 'frozen', currentC: -15.8, status: 'menyimpang' })).toBe('Frozen −15,8 °C · Menyimpang')
  })
  it('catatan zona menyimpang: bedakan "masih di luar target" dan "sekarang sudah dalam target"', () => {
    expect(tempNote({ zone: 'frozen', currentC: -20.8, status: 'menyimpang' }))
      .toBe('di luar target lebih dari 30 menit dalam 24 jam terakhir; saat ini sudah dalam target')
    expect(tempNote({ zone: 'frozen', currentC: -15.8, status: 'menyimpang' }))
      .toBe('di luar target lebih dari 30 menit dalam 24 jam terakhir; saat ini masih di luar target')
    expect(tempNote({ zone: 'chilled', currentC: null, status: 'menyimpang' }))
      .toBe('di luar target lebih dari 30 menit dalam 24 jam terakhir')
    expect(tempNote({ zone: 'chilled', currentC: 4.2, status: 'normal' })).toBeNull()
  })
})

describe('advisor', () => {
  it('label jenis dan label dampak dalam kata', () => {
    expect(ADVICE_KIND.mutasi.label).toBe('Mutasi stok')
    expect(ADVICE_KIND.rute.label).toBe('Rute lambat')
    expect(ADVICE_KIND.suhu.label).toBe('Suhu')
    expect(ADVICE_KIND.kuota.label).toBe('Kuota truk')
    expect(ADVICE_KIND.akurasi.label).toBe('Akurasi stok')
    expect(ADVICE_KIND.mutasi.impact).toBe('Potensi hemat')
  })
})

describe('log gate-in', () => {
  const row = (date: string, warehouseCode: string, slot: 1 | 2) => ({ id: `${date}-${warehouseCode}-${slot}`, date, warehouseCode, slot })
  it('dibagi hari ini / mendatang (naik) / sebelumnya (turun)', () => {
    const rows = [
      row('2026-11-25', 'KJY', 1), row('2026-11-30', 'SDA', 1), row('2026-11-27', 'SBY', 1),
      row('2026-11-27', 'KJY', 2), row('2026-11-28', 'KJY', 1), row('2026-11-26', 'SDA', 2),
    ]
    const s = splitGateLog(rows, '2026-11-27')
    expect(s.today.map((r) => r.id)).toEqual(['2026-11-27-KJY-2', '2026-11-27-SBY-1'])
    expect(s.upcoming.map((r) => r.date)).toEqual(['2026-11-28', '2026-11-30'])
    expect(s.past.map((r) => r.date)).toEqual(['2026-11-26', '2026-11-25'])
  })
  it('kata status booking & WA, tombol aksi per status', () => {
    expect(BOOKING_STATUS.terjadwal.word).toBe('Terjadwal')
    expect(BOOKING_STATUS.tidak_datang.word).toBe('Tidak datang')
    expect(WA_STATUS.terkirim).toBe('Terkirim')
    expect(WA_STATUS.pratinjau).toBe('Pratinjau')
    expect(WA_STATUS.gagal).toBe('Gagal')
    expect(nextActions('terjadwal')).toEqual([{ to: 'tiba', label: 'Tandai tiba' }, { to: 'tidak_datang', label: 'Tidak datang' }])
    expect(nextActions('tiba')).toEqual([{ to: 'selesai', label: 'Selesai' }])
    expect(nextActions('selesai')).toEqual([])
    expect(nextActions('tidak_datang')).toEqual([])
  })
})
