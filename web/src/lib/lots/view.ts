import type { FefoStatus } from '@/lib/domain/fefo'
import { formatDateShort, formatDecimal1 } from '@/lib/format'

/** Lot produksi `<pabrik>-<kode pendek SKU>-<NNN>` (tanpa tanggal: tanggal seed digeser tiap hari, kode tidak). */
export const LOT_CODE_RE = /^[A-Z]{3}-[A-Z]{3}-\d{3}$/
/** Nomor batch: "B-0078", "b78", "B0078" → "B-0078". */
const BATCH_RE = /^B-?(\d{1,4})$/i

export type LotQuery =
  | { kind: 'lot'; lotCode: string }
  | { kind: 'batch'; batchId: string }
  | { kind: 'text'; words: string[] }

export const LOT_QUERY_MAX = 60

/** Jenis pencarian dari teks bebas; null bila kosong / terlalu panjang. */
export function parseLotQuery(raw: string): LotQuery | null {
  const q = raw.trim().replace(/\s+/g, ' ')
  if (!q || q.length > LOT_QUERY_MAX) return null
  const up = q.toUpperCase()
  if (LOT_CODE_RE.test(up)) return { kind: 'lot', lotCode: up }
  const m = BATCH_RE.exec(q)
  if (m) return { kind: 'batch', batchId: `B-${m[1].padStart(4, '0')}` }
  const words = q.toLowerCase().split(' ').filter((w) => w.length >= 2).slice(0, 4)
  return words.length ? { kind: 'text', words } : null
}

/** Tanggal produksi = kedaluwarsa − umur simpan SKU ('YYYY-MM-DD'). */
export function productionDate(expiry: string, shelfLifeDays: number): string {
  const [y, m, d] = expiry.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d - shelfLifeDays)).toISOString().slice(0, 10)
}

export type LotHold = { lotCode: string; actor: string; actorLabel: string; at: string }

export type LotBatch = {
  id: string; warehouseCode: string; warehouseName: string; qtyCartons: number; valueRp: number
  expiry: string; daysLeft: number; damaged: boolean; status: FefoStatus; receivedDate: string
  /** Surat jalan masuk bila masih di jendela pengiriman; null = kedatangan sebelum 30 hari terakhir. */
  inbound: {
    sjCode: string; route: string; departedAt: string | null; arrivedAt: string | null
    hours: number | null; targetHours: number
  } | null
  /** Suhu ruang (gudang × zona) sejak batch diterima, sejauh data bacaan tersedia. */
  temp: { since: string | null; partial: boolean; status: 'normal' | 'menyimpang' | 'tanpa-data'; minutesOut: number; episodes: number }
}

export type LotDetail = {
  lotCode: string
  factory: { code: string; name: string; city: string }
  productionDate: string
  sku: { code: string; name: string; zone: 'chilled' | 'frozen' }
  /** Kedaluwarsa paling awal di lot (biasanya sama untuk semua batch). */
  expiry: string
  batches: LotBatch[]
  totalCartons: number
  totalValueRp: number
  hold: LotHold | null
  /** Lot lain SKU yang sama yang tetap boleh keluar (tidak ditahan sesi ini, tidak expired/rusak). */
  others: { lots: number; cartons: number }
  executors: { id: string; label: string }[]
}

export type LotListItem = {
  lotCode: string; skuName: string; factoryName: string; productionDate: string; expiry: string
  daysLeft: number; status: FefoStatus; warehouses: number; cartons: number; held: boolean
}

export type LotSearchResult =
  | { kind: 'lot'; lot: LotDetail; ms: number }
  | { kind: 'list'; query: string; lots: LotListItem[]; total: number; ms: number }
  | { kind: 'none'; query: string; ms: number }

export const LOT_LIST_MAX = 8

/** Waktu server terukur: 184 → '0,18 dtk', 1234 → '1,2 dtk'. */
export function formatSeconds(ms: number): string {
  const s = Math.max(ms, 1) / 1000
  if (s < 1) return `${s.toFixed(2).replace('.', ',')} dtk`
  return `${formatDecimal1(s)} dtk`
}

const hhmm = (iso: string) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(new Date(iso)).replace(':', '.')
const dayOf = (iso: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date(iso))

/** "19 Nov 04.05 → 11.20 · 7,3 jam" (tanggal tiba disebut bila beda hari). */
export function inboundTimes(i: NonNullable<LotBatch['inbound']>): string {
  if (!i.departedAt || !i.arrivedAt) return i.arrivedAt ? `tiba ${formatDateShort(dayOf(i.arrivedAt))} ${hhmm(i.arrivedAt)}` : 'belum tiba'
  const d0 = dayOf(i.departedAt)
  const d1 = dayOf(i.arrivedAt)
  const arr = d0 === d1 ? hhmm(i.arrivedAt) : `${formatDateShort(d1)} ${hhmm(i.arrivedAt)}`
  return `${formatDateShort(d0)} ${hhmm(i.departedAt)} → ${arr}`
}

/** "7,3 jam · 3,7 jam di atas target" / "2,0 jam · sesuai target". */
export function inboundLate(i: NonNullable<LotBatch['inbound']>): { text: string; late: boolean } | null {
  if (i.hours === null) return null
  const diff = i.hours - i.targetHours
  const late = diff > 0.05
  return {
    late,
    text: `${formatDecimal1(i.hours)} jam · ${late ? `${formatDecimal1(diff)} jam di atas target` : 'sesuai target'}`,
  }
}

/** "Normal · data sejak 4 Nov" / "Pernah di luar target 110 menit · data sejak 4 Nov" / "Belum ada bacaan suhu". */
export function tempLine(t: LotBatch['temp']): { status: string; since: string | null } {
  if (t.status === 'tanpa-data' || !t.since) return { status: 'Belum ada bacaan suhu', since: null }
  const since = `data sejak ${formatDateShort(dayOf(t.since))}`
  if (t.status === 'normal') return { status: 'Normal', since }
  return { status: `Pernah di luar target ${t.minutesOut} menit${t.episodes > 1 ? ` (${t.episodes} kali)` : ''}`, since }
}
