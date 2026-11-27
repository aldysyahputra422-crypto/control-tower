/** Teks & aturan tampilan panel Control Tower (tanpa React; aman di server & klien). */
import type { AdviceKind } from '@/lib/domain/advisor'
import { WAREHOUSE_ORDER } from '@/lib/domain/constants'
import type { FefoStatus } from '@/lib/domain/fefo'
import { zoneInRange } from '@/lib/domain/kpi'
import { formatRupiah } from '@/lib/format'

/**
 * §7.1 + §10.5: warna tidak pernah sendirian. Tiap pita FEFO punya kata, aturan, dan tindakan;
 * di rak, posisi (kiri = mendesak) dan arsiran Expired ikut membawa arti. Tidak ada glyph bentuk.
 */
export const FEFO_META: Record<FefoStatus, { word: string; rule: string; action: string; count: string }> = {
  hitam: { word: 'Expired', rule: '≤ 0 hari atau rusak', action: 'Blokir, karantina', count: 'batch expired' },
  merah: { word: 'Kritis', rule: '1–30 hari lagi', action: 'Mutasi atau clearance', count: 'batch kritis' },
  kuning: { word: 'Waspada', rule: '31–90 hari lagi', action: 'Keluarkan lebih dulu', count: 'batch waspada' },
  hijau: { word: 'Aman', rule: 'lebih dari 90 hari', action: 'Kirim normal', count: 'batch aman' },
}

/** Kiri → kanan di rak: paling mendesak dulu. */
export const FEFO_ORDER: readonly FefoStatus[] = ['hitam', 'merah', 'kuning', 'hijau']

type BatchLike = {
  id: string; skuName: string; qtyCartons: number; daysLeft: number; damaged: boolean; status: FefoStatus; valueRp: number
}

/** Kata status untuk satu batch: hitam dipecah jadi Expired / Karantina (rusak). */
export function batchWord(b: Pick<BatchLike, 'status' | 'damaged'>): string {
  if (b.status !== 'hitam') return FEFO_META[b.status].word
  return b.damaged ? 'Karantina' : 'Expired'
}

/**
 * Stempel "hari lagi" (signature dasbor): angka sisa hari dalam kotak bergaris tinta status,
 * seperti cap EXP di karton. Kedaluwarsa = 'EXP', rusak = 'Rusak'.
 */
export function daysLeftStamp(b: Pick<BatchLike, 'daysLeft' | 'damaged'>): { figure: string; unit: string; short: string } {
  if (b.damaged) return { figure: 'Rusak', unit: 'karantina', short: 'karantina' }
  if (b.daysLeft > 0) return { figure: String(b.daysLeft), unit: 'hari lagi', short: 'hari' }
  if (b.daysLeft === 0) return { figure: 'EXP', unit: 'hari ini', short: 'hari ini' }
  return { figure: 'EXP', unit: `${-b.daysLeft} hari lalu`, short: `${-b.daysLeft} hr lalu` }
}

/** Label status singkat di callout: 'Kritis · 2 hari lagi', 'Expired · 5 hari lalu', 'Karantina · rusak'. */
export function batchTag(b: Pick<BatchLike, 'status' | 'daysLeft' | 'damaged'>): string {
  if (b.damaged) return `${batchWord(b)} · rusak`
  const s = daysLeftStamp(b)
  return `${batchWord(b)} · ${s.figure === 'EXP' ? s.unit : `${s.figure} ${s.unit}`}`
}

/** Sisa umur dalam kalimat ("sisa 18 hari", "sisa 0 hari (kedaluwarsa 5 hari lalu)", "rusak"). */
export function batchRemaining(b: Pick<BatchLike, 'daysLeft' | 'damaged'>): string {
  if (b.damaged) return 'rusak'
  if (b.daysLeft > 0) return `sisa ${b.daysLeft} hari`
  return b.daysLeft === 0 ? 'sisa 0 hari (kedaluwarsa hari ini)' : `sisa 0 hari (kedaluwarsa ${-b.daysLeft} hari lalu)`
}

export function batchAriaLabel(b: BatchLike): string {
  return `Batch ${b.id}, ${b.skuName}, ${b.qtyCartons} karton, ${batchRemaining(b)}, ${batchWord(b)}, ${formatRupiah(b.valueRp)}`
}

// ── suhu ───────────────────────────────────────────────────────────────────────
export type ZoneName = 'chilled' | 'frozen'

export function formatCelsius(c: number | null): string {
  if (c === null || !Number.isFinite(c)) return '—'
  const body = Math.abs(Math.round(c * 10) / 10).toFixed(1).replace('.', ',')
  return `${c < 0 && body !== '0,0' ? '−' : ''}${body} °C`
}

export const ZONE_LABEL: Record<ZoneName, string> = { chilled: 'Chilled', frozen: 'Frozen' }

export function zoneTarget(zone: ZoneName): string {
  return zone === 'chilled' ? 'target 2–8 °C' : 'target ≤ −18 °C'
}

export const TEMP_WORD = { normal: 'Normal', menyimpang: 'Menyimpang' } as const

const DEVIATION = 'di luar target lebih dari 30 menit dalam 24 jam terakhir'

/** Keterangan di bawah zona yang Menyimpang; null bila Normal. */
export function tempNote(z: { zone: ZoneName; currentC: number | null; status: 'normal' | 'menyimpang' }): string | null {
  if (z.status !== 'menyimpang') return null
  if (z.currentC === null || !Number.isFinite(z.currentC)) return DEVIATION
  return `${DEVIATION}; saat ini ${zoneInRange(z.zone, z.currentC) ? 'sudah dalam target' : 'masih di luar target'}`
}

export function zoneLine(z: { zone: ZoneName; currentC: number | null; status: 'normal' | 'menyimpang' }): string {
  return `${ZONE_LABEL[z.zone]} ${formatCelsius(z.currentC)} · ${TEMP_WORD[z.status]}`
}

// ── advisor ────────────────────────────────────────────────────────────────────
/** Label jenis saran dan arti angka Rupiahnya (berbeda per aturan, lihat §7.5). */
export const ADVICE_KIND: Record<AdviceKind, { label: string; impact: string }> = {
  mutasi: { label: 'Mutasi stok', impact: 'Potensi hemat' },
  rute: { label: 'Rute lambat', impact: 'Biaya jam truk terbuang (30 hari)' },
  suhu: { label: 'Suhu', impact: 'Nilai stok terancam di zona ini' },
  kuota: { label: 'Kuota truk', impact: 'Potensi hemat demurrage' },
  akurasi: { label: 'Akurasi stok', impact: 'Nilai selisih hitung stok' },
}

// ── log gate-in ────────────────────────────────────────────────────────────────
export type BookingStatus = 'terjadwal' | 'tiba' | 'selesai' | 'tidak_datang'

export const BOOKING_STATUS: Record<BookingStatus, { word: string }> = {
  terjadwal: { word: 'Terjadwal' },
  tiba: { word: 'Tiba' },
  selesai: { word: 'Selesai' },
  tidak_datang: { word: 'Tidak datang' },
}

export const WA_STATUS: Record<string, string> = { terkirim: 'Terkirim', pratinjau: 'Pratinjau', gagal: 'Gagal' }

export function nextActions(s: BookingStatus): { to: BookingStatus; label: string }[] {
  if (s === 'terjadwal') return [{ to: 'tiba', label: 'Tandai tiba' }, { to: 'tidak_datang', label: 'Tidak datang' }]
  if (s === 'tiba') return [{ to: 'selesai', label: 'Selesai' }]
  return []
}

const whRank = (c: string) => {
  const i = (WAREHOUSE_ORDER as readonly string[]).indexOf(c)
  return i < 0 ? 99 : i
}

/** Hari ini (urut gudang, slot) · mendatang (tanggal naik) · sebelumnya (tanggal turun). */
export function splitGateLog<T extends { date: string; warehouseCode: string; slot: number }>(rows: T[], today: string) {
  const within = (a: T, b: T) => whRank(a.warehouseCode) - whRank(b.warehouseCode) || a.slot - b.slot
  return {
    today: rows.filter((r) => r.date === today).sort(within),
    upcoming: rows.filter((r) => r.date > today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : within(a, b))),
    past: rows.filter((r) => r.date < today).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : within(a, b))),
  }
}
