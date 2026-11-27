import { describe, expect, it } from 'vitest'
import {
  FEFO_META, ADVICE_KIND, BOOKING_STATUS, WA_STATUS, batchAriaLabel, batchBoxText, batchWord, formatCelsius,
  nextActions, splitGateLog, zoneLine, zoneTarget,
} from '@/lib/tower-view'

const b = (over: Partial<Parameters<typeof batchAriaLabel>[0]> = {}) => ({
  id: 'B-0412', skuName: 'Yoghurt Stroberi 200 ml', qtyCartons: 120, daysLeft: 18, damaged: false,
  status: 'merah' as const, valueRp: 18_000_000, ...over,
})

describe('FEFO_META', () => {
  it('kata, bentuk, aturan, dan tindakan per status', () => {
    expect(FEFO_META.hijau).toMatchObject({ word: 'Aman', shape: 'circle', rule: '> 90 hari', action: 'Kirim normal' })
    expect(FEFO_META.kuning).toMatchObject({ word: 'Waspada', shape: 'triangle', rule: '31–90 hari', action: 'Keluarkan lebih dulu (FEFO)' })
    expect(FEFO_META.merah).toMatchObject({ word: 'Kritis', shape: 'diamond', rule: '1–30 hari', action: 'Mutasi/clearance' })
    expect(FEFO_META.hitam).toMatchObject({ word: 'Expired/Karantina', shape: 'square', rule: '0 hari / rusak', action: 'Blokir, jangan dikirim' })
  })
})

describe('kotak batch', () => {
  it('angka sisa hari; hitam kedaluwarsa = 0; rusak = Rusak', () => {
    expect(batchBoxText(b())).toBe('18')
    expect(batchBoxText(b({ status: 'hitam', daysLeft: -5 }))).toBe('0')
    expect(batchBoxText(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toBe('Rusak')
  })
  it('kata status per batch membedakan Expired dan Karantina', () => {
    expect(batchWord(b())).toBe('Kritis')
    expect(batchWord(b({ status: 'hitam', daysLeft: 0 }))).toBe('Expired')
    expect(batchWord(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toBe('Karantina')
  })
  it('aria-label lengkap', () => {
    expect(batchAriaLabel(b())).toBe('Batch B-0412, Yoghurt Stroberi 200 ml, 120 karton, sisa 18 hari, Kritis, Rp 18 jt')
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
