/**
 * Geometri & agregasi "Rak umur simpan" (panel FEFO). Tanpa React; status selalu dari domain (`fefoStatus`
 * lewat lapisan kueri), modul ini hanya mengelompokkan, menjumlah, dan memetakan hari → posisi.
 */
import type { FefoStatus } from '@/lib/domain/fefo'

/** Kiri → kanan: Expired, Kritis, Waspada, Aman. */
export const BAND_ORDER: readonly FefoStatus[] = ['hitam', 'merah', 'kuning', 'hijau']

/**
 * Lebar tiap pita pada rak bersama (pecahan 0–1). Expired sempit (satu tumpukan),
 * Kritis paling lebar per hari, skala dipadatkan setelah 90 hari.
 */
export const BAND_SPAN: Record<FefoStatus, readonly [number, number]> = {
  hitam: [0, 0.12],
  merah: [0.12, 0.42],
  kuning: [0.42, 0.68],
  hijau: [0.68, 1],
}

/** Rentang hari tiap pita pada penggaris (Expired tidak punya skala hari). */
const BAND_DAYS: Record<Exclude<FefoStatus, 'hitam'>, readonly [number, number]> = {
  merah: [0, 30],
  kuning: [30, 90],
  hijau: [90, 365],
}

/** Jumlah kolom balok per pita (± 24 px per kolom pada lebar 1440). */
export const BAND_BINS: Record<FefoStatus, number> = { hitam: 1, merah: 12, kuning: 10, hijau: 13 }

const width = (s: FefoStatus) => BAND_SPAN[s][1] - BAND_SPAN[s][0]

/** Hari → posisi x (0–1) pada penggaris: 0 di awal Kritis, 365+ dijepit di ujung kanan. */
export function dayToX(days: number): number {
  if (days <= 0) return BAND_SPAN.merah[0]
  const band = days <= 30 ? 'merah' : days <= 90 ? 'kuning' : 'hijau'
  const [lo, hi] = BAND_DAYS[band]
  return BAND_SPAN[band][0] + ((Math.min(days, hi) - lo) / (hi - lo)) * width(band)
}

export const RULER_TICKS: { day: number; label: string; x: number }[] = [0, 7, 30, 60, 90, 180, 270, 365]
  .map((day) => ({ day, label: day === 365 ? '365+' : String(day), x: dayToX(day) }))

type RackBatch = { id: string; daysLeft: number; damaged: boolean; status: FefoStatus; valueRp: number }

/** Kolom balok: pita = status domain; Expired/rusak selalu satu kolom. */
export function rackBin(b: Pick<RackBatch, 'daysLeft' | 'damaged' | 'status'>): { band: FefoStatus; bin: number } {
  const band = b.status
  if (band === 'hitam') return { band, bin: 0 }
  const [lo, hi] = BAND_DAYS[band]
  const f = (Math.min(b.daysLeft, hi) - lo) / (hi - lo)
  return { band, bin: Math.max(0, Math.min(BAND_BINS[band] - 1, Math.floor(f * BAND_BINS[band]))) }
}

/** Pusat kolom pada rak (0–1). */
export function binCenterX(band: FefoStatus, bin: number): number {
  return BAND_SPAN[band][0] + ((bin + 0.5) / BAND_BINS[band]) * width(band)
}

/** Rusak dihitung 0 hari (ikut diblokir di depan). */
const effDays = (b: Pick<RackBatch, 'daysLeft' | 'damaged'>) => (b.damaged ? Math.min(0, b.daysLeft) : b.daysLeft)

export type RackBlock<T> = { batch: T; band: FefoStatus; bin: number; stack: number; x: number }

/**
 * Tata letak satu baris rak: urut pita → kolom → tumpukan. Di satu kolom, batch paling mendesak
 * di paling bawah (tumpukan 0). Urutan ini juga urutan tombol panah kiri/kanan.
 */
export function layoutRow<T extends Pick<RackBatch, 'id' | 'daysLeft' | 'damaged' | 'status'>>(batches: T[]): RackBlock<T>[] {
  const placed = batches.map((batch) => ({ batch, ...rackBin(batch) }))
  placed.sort((a, b) =>
    BAND_ORDER.indexOf(a.band) - BAND_ORDER.indexOf(b.band) || a.bin - b.bin
    || effDays(a.batch) - effDays(b.batch) || (a.batch.id < b.batch.id ? -1 : a.batch.id > b.batch.id ? 1 : 0))
  const height = new Map<string, number>()
  return placed.map((p) => {
    const key = `${p.band}|${p.bin}`
    const stack = height.get(key) ?? 0
    height.set(key, stack + 1)
    return { ...p, stack, x: binCenterX(p.band, p.bin) }
  })
}

export type BandTotal = { count: number; valueRp: number }
type Bands = Record<FefoStatus, BandTotal>
const emptyBands = (): Bands => ({
  hitam: { count: 0, valueRp: 0 }, merah: { count: 0, valueRp: 0 }, kuning: { count: 0, valueRp: 0 }, hijau: { count: 0, valueRp: 0 },
})

/** Jumlah batch + Rp per gudang × pita, total per pita, dan Value at Risk (Kritis + Expired). */
export function rackSummary<W extends { code: string; name: string; batches: Pick<RackBatch, 'status' | 'valueRp'>[] }>(fefo: W[]) {
  const totals = emptyBands()
  const rows = fefo.map((w) => {
    const bands = emptyBands()
    for (const b of w.batches) {
      bands[b.status].count++
      bands[b.status].valueRp += b.valueRp
      totals[b.status].count++
      totals[b.status].valueRp += b.valueRp
    }
    return {
      code: w.code, name: w.name, wh: w, bands, batches: w.batches.length,
      valueAtRisk: bands.merah.valueRp + bands.hitam.valueRp,
    }
  })
  // Array.prototype.sort stabil: VaR sama → urutan gudang asal tetap
  rows.sort((a, b) => b.valueAtRisk - a.valueAtRisk)
  return {
    rows,
    totals,
    valueAtRisk: totals.merah.valueRp + totals.hitam.valueRp,
    batchesAtRisk: totals.merah.count + totals.hitam.count,
    batches: rows.reduce((a, r) => a + r.batches, 0),
  }
}

export const WEEK_DAYS = 7
export const WEEK_MAX = 10

/**
 * "Tangani minggu ini": ringkasan Expired/rusak, lalu batch Kritis ≤ 7 hari (urut sisa hari, lalu Rp terbesar),
 * maksimal 10 baris. `kritis` = semua batch Kritis untuk "Lihat semua".
 */
export function weekList<T extends RackBatch>(batches: T[]) {
  const blocked = batches.filter((b) => b.status === 'hitam')
  const order = (a: T, b: T) => a.daysLeft - b.daysLeft || b.valueRp - a.valueRp || (a.id < b.id ? -1 : 1)
  const kritis = batches.filter((b) => b.status === 'merah').sort(order)
  const urgent = kritis.filter((b) => b.daysLeft <= WEEK_DAYS)
  const shown = urgent.slice(0, WEEK_MAX)
  return {
    blocked: {
      count: blocked.length,
      valueRp: blocked.reduce((a, b) => a + b.valueRp, 0),
      expired: blocked.filter((b) => !b.damaged).length,
      damaged: blocked.filter((b) => b.damaged).length,
    },
    urgent,
    urgentValueRp: urgent.reduce((a, b) => a + b.valueRp, 0),
    shown,
    kritis,
    rest: kritis.length - shown.length,
  }
}

/**
 * Semua batch satu gudang × pita (atau semua gudang bila `code` null), urut sisa hari (rusak = 0) lalu id.
 * Pengganti berukuran penuh untuk balok kecil di rak: tiap ringkasan pita membuka daftar ini.
 */
export function bandList<T extends Pick<RackBatch, 'id' | 'daysLeft' | 'damaged' | 'status'> & { warehouseCode: string }>(
  batches: T[], code: string | null, band: FefoStatus,
): T[] {
  return batches
    .filter((b) => b.status === band && (code === null || b.warehouseCode === code))
    .sort((a, b) => effDays(a) - effDays(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
