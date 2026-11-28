import type { Advice } from '@/lib/domain/advisor'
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
    expect(daysLeftStamp(b({ daysLeft: 2 }))).toEqual({ figure: '2', unit: 'hari lagi', short: 'hari lagi' })
    expect(daysLeftStamp(b({ daysLeft: 1 }))).toEqual({ figure: '1', unit: 'hari lagi', short: 'hari lagi' })
    expect(daysLeftStamp(b({ status: 'hitam', daysLeft: 0 }))).toEqual({ figure: 'EXP', unit: 'hari ini', short: 'hari ini' })
    expect(daysLeftStamp(b({ status: 'hitam', daysLeft: -5 }))).toEqual({ figure: 'EXP', unit: '5 hari lalu', short: '5 hari lalu' })
    expect(daysLeftStamp(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toEqual({ figure: 'Rusak', unit: 'karantina', short: 'karantina' })
  })
  it('label status singkat untuk callout', () => {
    expect(batchTag(b({ daysLeft: 2 }))).toBe('Kritis · 2 hari lagi')
    expect(batchTag(b({ status: 'hijau', daysLeft: 120 }))).toBe('Aman · 120 hari lagi')
    expect(batchTag(b({ status: 'hitam', daysLeft: -5 }))).toBe('Expired · 5 hari lalu')
    expect(batchTag(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toBe('Expired · rusak')
  })
})

describe('balok batch', () => {
  it('kata status per batch selalu salah satu dari 4 kata; rusak hanya alasan', () => {
    expect(batchWord(b())).toBe('Kritis')
    expect(batchWord(b({ status: 'hitam', daysLeft: 0 }))).toBe('Expired')
    expect(batchWord(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toBe('Expired')
  })
  it('aria-label lengkap', () => {
    expect(batchAriaLabel(b())).toBe('Batch B-0412, Yoghurt Stroberi 200 ml, 120 karton, sisa 18 hari, Kritis, Rp 18,0 jt')
    expect(batchAriaLabel(b({ status: 'hitam', daysLeft: -5, valueRp: 6_912_000 })))
      .toBe('Batch B-0412, Yoghurt Stroberi 200 ml, 120 karton, sisa 0 hari (kedaluwarsa 5 hari lalu), Expired, Rp 6,9 jt')
    expect(batchAriaLabel(b({ status: 'hitam', daysLeft: 0 }))).toContain('sisa 0 hari (kedaluwarsa hari ini), Expired')
    expect(batchAriaLabel(b({ status: 'hitam', daysLeft: 40, damaged: true }))).toContain('rusak, Expired')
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
    expect(zoneLine({ zone: 'frozen', currentC: -15.8, status: 'menyimpang' })).toBe('Frozen −15,8 °C · Menyimpang · masih di luar target')
  })
  it('kata status suhu membedakan "masih" dan "sempat"; catatan menjelaskan kejadiannya', async () => {
    const { tempStatusWord } = await import('@/lib/tower-view')
    expect(tempStatusWord({ zone: 'frozen', currentC: -20.8, status: 'menyimpang' })).toBe('Sempat menyimpang · kini normal')
    expect(tempStatusWord({ zone: 'frozen', currentC: -15.8, status: 'menyimpang' })).toBe('Menyimpang · masih di luar target')
    expect(tempStatusWord({ zone: 'chilled', currentC: null, status: 'menyimpang' })).toBe('Menyimpang')
    expect(tempStatusWord({ zone: 'chilled', currentC: 4.2, status: 'normal' })).toBe('Normal')
    expect(tempNote({ zone: 'frozen', currentC: -20.8, status: 'menyimpang' }))
      .toBe('di luar target lebih dari 30 menit dalam 24 jam terakhir')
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

describe('keterbacaan awam (§10.5)', () => {
  // impor di sini agar blok lama tidak berubah
  it('akurasi vs target ≥ 98% (asumsi)', async () => {
    const { accuracyContext } = await import('@/lib/tower-view')
    expect(accuracyContext(0.986)).toEqual({ ok: true, text: 'target ≥ 98,0% · tercapai' })
    expect(accuracyContext(0.98)).toEqual({ ok: true, text: 'target ≥ 98,0% · tercapai' })
    expect(accuracyContext(0.9734)).toEqual({ ok: false, text: 'target ≥ 98,0% · di bawah target' })
  })
  it('rusak/retur vs batas wajar ≤ 2% (asumsi)', async () => {
    const { damageContext } = await import('@/lib/tower-view')
    expect(damageContext(0.01)).toEqual({ ok: true, text: 'batas wajar ≤ 2,0% · dalam batas' })
    expect(damageContext(0.02)).toEqual({ ok: true, text: 'batas wajar ≤ 2,0% · dalam batas' })
    expect(damageContext(0.031)).toEqual({ ok: false, text: 'batas wajar ≤ 2,0% · melewati batas' })
  })
  it('lead time vs target: lebih lambat / lebih cepat / sesuai; target 0 → tanpa pembanding', async () => {
    const { leadTimeContext } = await import('@/lib/tower-view')
    expect(leadTimeContext(2.9, 2.5)).toEqual({ ok: false, text: '16,0% lebih lambat dari target' })
    expect(leadTimeContext(2.4, 2.5)).toEqual({ ok: true, text: '4,0% lebih cepat dari target' })
    expect(leadTimeContext(2.5, 2.5)).toEqual({ ok: true, text: 'sesuai target' })
    expect(leadTimeContext(2.5, 0)).toBeNull()
  })
  it('porsi Value at Risk dari seluruh nilai stok', async () => {
    const { shareOfStock } = await import('@/lib/tower-view')
    expect(shareOfStock(840_300_000, 9_400_000_000)).toBe('8,9% dari total nilai stok Rp 9,40 M')
    expect(shareOfStock(1, 0)).toBeNull()
  })
  it('kosakata: tiap istilah punya label, judul, petunjuk 1 baris, dan 1–3 kalimat', async () => {
    const { TERMS } = await import('@/lib/tower-view')
    for (const t of Object.values(TERMS)) {
      expect(t.hint.length).toBeGreaterThan(0)
      expect(t.hint.length).toBeLessThanOrEqual(110)
      const sentences = t.body.join(' ').split(/(?<=[.!?])\s+(?=[A-Z"])/).length
      expect(sentences, t.label).toBeGreaterThanOrEqual(1)
      expect(sentences, t.label).toBeLessThanOrEqual(3)
    }
    for (const k of ['var', 'waspada', 'akurasi', 'retur', 'leadTime', 'demurrage', 'fefo', 'suhu', 'gate', 'kodeBooking', 'slot'] as const) {
      expect(TERMS[k]).toBeDefined()
    }
    expect(TERMS.akurasi.body.join(' ')).toMatch(/cycle count/)
    expect(TERMS.suhu.body.join(' ')).toMatch(/Chilled[^]*Frozen[^]*Menyimpang/)
    expect(TERMS.gate.body.join(' ')).toMatch(/Surat Jalan[^]*Gate Pass/)
    expect(TERMS.fefo.body.join(' ')).toMatch(/tengah kelompok/)
  })
  it('panel "Cara membaca": 5 langkah ≤ 15 kata; legenda memakai 4 kata status yang sama', async () => {
    const { GUIDE_STEPS, STATUS_LEGEND } = await import('@/lib/tower-view')
    expect(GUIDE_STEPS).toHaveLength(5)
    for (const s of GUIDE_STEPS) {
      const words = `${s.lead} ${s.text} ${s.link?.label ?? ''}`.trim().split(/\s+/).length
      expect(words, s.lead).toBeLessThanOrEqual(15)
    }
    expect(STATUS_LEGEND.map((l) => l.word)).toEqual(['Expired', 'Kritis', 'Waspada', 'Aman'])
  })
  it('keterangan foto: hanya PNG (hasil stilisasi) yang diklaim "3 warna"', async () => {
    const { isStylisedPhoto, truckPhotoCaption } = await import('@/lib/tower-view')
    expect(isStylisedPhoto('p-1-truck.png')).toBe(true)
    expect(isStylisedPhoto('p-1-truck.jpg')).toBe(false)
    expect(isStylisedPhoto(null)).toBe(false)
    expect(truckPhotoCaption('p-1-truck.png')).toContain('3 warna')
    expect(truckPhotoCaption('p-1-truck.jpg')).not.toContain('3 warna')
  })
})

describe('label Rp saran (round 3)', () => {
  it('tiap jenis saran punya label 2–6 kata; suhu menyebut ruangnya', async () => {
    const { ADVICE_KIND, adviceImpact, adviceZone } = await import('@/lib/tower-view')
    expect(ADVICE_KIND.akurasi.impact).toBe('Nilai selisih hitung')
    expect(ADVICE_KIND.kuota.impact).toBe('Potensi hemat demurrage')
    const s = { kind: 'suhu' as const, title: 'Cek cold room di Gudang Mojokerto', zone: 'frozen' as const }
    expect(adviceZone(s)).toBe('frozen')
    // zona dari field Advisor, bukan dari judul
    const byTitleOnly: Pick<Advice, 'kind' | 'title'> = { kind: 'suhu', title: 'Cek cold room chilled' }
    expect(adviceZone(byTitleOnly)).toBeNull()
    expect(adviceZone({ kind: 'mutasi', zone: 'frozen' })).toBeNull()
    expect(adviceImpact(s)).toBe('Nilai seluruh stok di ruang beku ini (semua status)')
    expect(adviceImpact({ kind: 'mutasi' })).toBe('Potensi hemat')
  })
})

describe('Log Gate-In: halaman pertama per tab (round final)', () => {
  it('server mengirim jumlah per tab + ≤ 10 baris per tab, hanya kolom tampil', async () => {
    const { gateLogFirstPage, gateLogSlice } = await import('@/lib/tower-view')
    const row = (i: number, date: string) => ({
      id: `id-${i}`, warehouseCode: 'SDA', warehouseName: 'Sidoarjo', date, slot: 1 + (i % 2), slotWindow: '08.00–11.00',
      sjCode: 'SJ', driverName: 'Budi', phoneMasked: '0812****6789', plate: `L ${i}`, gatePass: 'GP', photoTruckKey: null,
      photoDocKey: null, status: 'terjadwal' as const, waStatus: 'pratinjau', createdAt: 'x', editable: false,
    })
    const rows = [
      ...Array.from({ length: 25 }, (_, i) => row(i, `2026-11-${String(1 + (i % 20)).padStart(2, '0')}`)),
      row(100, '2026-11-27'), row(101, '2026-11-28'),
    ]
    const g = gateLogFirstPage(rows, '2026-11-27')
    expect(g.counts).toEqual({ today: 1, upcoming: 1, past: 25 })
    expect(g.rows.past).toHaveLength(10)
    expect(g.rows.today[0]).not.toHaveProperty('warehouseCode')
    expect(g.rows.today[0]).not.toHaveProperty('sjCode')
    expect(g.rows.today[0]).not.toHaveProperty('createdAt')
    const s2 = gateLogSlice(rows, '2026-11-27', 'past', 10, 10)
    expect(s2.total).toBe(25)
    expect(s2.rows.map((r) => r.id)).not.toContain(g.rows.past[0].id)
    expect(gateLogSlice(rows, '2026-11-27', 'past', 20, 10).rows).toHaveLength(5)
  })
})
