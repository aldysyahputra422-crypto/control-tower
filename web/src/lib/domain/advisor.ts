import {
  ACCURACY_THRESHOLD, COVER_DAYS_TARGET, DEMURRAGE_COST_PER_NIGHT, LATE_ROUTE_THRESHOLD,
  MAX_TRUCKS_PER_DAY, QUOTA_BUSY_THRESHOLD, TRANSPORT_COST_PER_CARTON_KM, TRUCK_COST_PER_HOUR,
} from './constants'
import { formatTanggal } from './dates'
import { defrostMoves, type DefrostEntry } from './defrost'
import { fefoStatus, type FefoStatus } from './fefo'
import { slowestRoutes, stockAccuracy } from './kpi'

export type AdviceKind = 'mutasi' | 'rute' | 'suhu' | 'defrost' | 'kuota' | 'akurasi'

export type Advice = {
  kind: AdviceKind
  title: string
  reason: string
  impactRp: number
  warehouseCode: string
  /** Hanya mutasi: gudang tujuan (asal = warehouseCode). */
  toWarehouseCode?: string
  /** Hanya mutasi: jalur lengkap, mis. "Gudang Sidoarjo (Sidoarjo) → Gudang Surabaya (Surabaya) · ±25 km · ±1 jam". */
  path?: string
  /** Hanya mutasi: batch yang disarankan (untuk stempel "hari lagi"). */
  batch?: { id: string; daysLeft: number; status: FefoStatus }
  /** Suhu: ruang yang menyimpang. Defrost: ruang yang jadwalnya digeser. */
  zone?: 'chilled' | 'frozen'
  /** Hanya rute: id rute pabrik → gudang, mis. "GRS-KJY". */
  routeId?: string
}

/** Semua angka sudah diagregasi oleh lapisan kueri (Task 11); tanpa tipe DB. */
export type AdvisorInput = {
  today: string // 'YYYY-MM-DD'
  warehouses: { code: string; name: string; city?: string }[]
  skus: { code: string; name: string; unitCostRp: number }[]
  batches: {
    id: string; skuCode: string; warehouseCode: string; qtyCartons: number; expiry: string; damaged: boolean
  }[]
  /** Rata-rata permintaan harian (karton) per gudang × SKU. */
  avgDailyDemand: { warehouseCode: string; skuCode: string; cartons: number }[]
  /** Stok saat ini per gudang × SKU. */
  stock: { warehouseCode: string; skuCode: string; cartons: number }[]
  distanceKm: (a: string, b: string) => number
  /** Ringkasan rute 30 hari; warehouseCode = gudang asal rute. */
  routes: {
    routeId: string; label: string; avgHours: number; targetHours: number; trips30d: number; warehouseCode: string
    factoryName: string; factoryCity?: string
  }[]
  zones: {
    warehouseCode: string; zone: 'chilled' | 'frozen'; status: 'normal' | 'menyimpang'; batchValueRp: number
  }[]
  /** Slot terpakai per gudang × tanggal untuk 7 hari ke depan. */
  occupancyNext7: { warehouseCode: string; date: string; used: number }[]
  cycleCounts: { warehouseCode: string; skuCode: string; systemQty: number; physicalQty: number }[]
  /** Jadwal defrost harian semua ruang; hanya ruang yang ada di `zones` yang dinilai. */
  defrost?: DefrostEntry[]
}

const MAX_CARDS = 6
const KIND_ORDER: Record<AdviceKind, number> = { mutasi: 0, suhu: 1, defrost: 2, kuota: 3, rute: 4, akurasi: 5 }
const DAY_MS = 86_400_000

const dayNum = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, day) / DAY_MS
}
const pctId = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', ',')
const numId = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', ',')

/** Kecepatan truk rata-rata yang juga dipakai target rute (target = km ÷ 40 + 1,5 jam bongkar-muat). */
export const TRUCK_SPEED_KMH = 40

/** Lama jalan mutasi antargudang, dibulatkan ke jam terdekat (minimal 1 jam), tanpa waktu bongkar-muat. */
export const transferHours = (km: number) => Math.max(1, Math.round(km / TRUCK_SPEED_KMH))

/** "Gudang Sidoarjo (Sidoarjo)"; kota dilewati bila tidak diketahui. */
export const placeLabel = (kind: 'Gudang' | 'Pabrik' | '', name: string, city?: string) => {
  const n = kind && !name.startsWith(kind) ? `${kind} ${name}` : name
  return city ? `${n} (${city})` : n
}

type Namer = { name: (code: string) => string; place: (code: string) => string }

function mutasi(input: AdvisorInput, { name, place }: Namer): Advice[] {
  const key = (w: string, s: string) => `${w}|${s}`
  const demand = new Map(input.avgDailyDemand.map((d) => [key(d.warehouseCode, d.skuCode), d.cartons]))
  const stock = new Map<string, number>()
  for (const s of input.stock) stock.set(key(s.warehouseCode, s.skuCode), (stock.get(key(s.warehouseCode, s.skuCode)) ?? 0) + s.cartons)
  const sku = new Map(input.skus.map((s) => [s.code, s]))
  const out: Advice[] = []

  // Alokasi berurutan FEFO lintas semua sumber: batch yang paling cepat kedaluwarsa dapat defisit Y lebih dulu.
  // remaining[Y|sku] berkurang per alokasi; plannedOut[X|sku] mengurangi stok X yang masih harus habis terjual.
  const remaining = new Map<string, number>()
  const plannedOut = new Map<string, number>()
  const ordered = [...input.batches].sort((a, b) =>
    (a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

  for (const b of ordered) {
    const status = fefoStatus(b.expiry, input.today, b.damaged)
    if (status !== 'kuning' && status !== 'merah') continue
    const s = sku.get(b.skuCode)
    if (!s) continue
    const sisaHari = dayNum(b.expiry) - dayNum(input.today)
    const demandX = demand.get(key(b.warehouseCode, b.skuCode)) ?? 0
    // FEFO: stok yang harus habis lebih dulu di X (batch lebih awal kedaluwarsa + batch ini).
    // Batch yang sudah kedaluwarsa (expiry ≤ hari ini) tidak bisa dijual lagi, jadi tidak ikut antre.
    const cumAhead = input.batches
      .filter((o) => o.warehouseCode === b.warehouseCode && o.skuCode === b.skuCode && !o.damaged
        && o.expiry > input.today
        && (o.expiry < b.expiry || (o.expiry === b.expiry && o.id <= b.id)))
      .reduce((a, o) => a + o.qtyCartons, 0) - (plannedOut.get(key(b.warehouseCode, b.skuCode)) ?? 0)
    const surplus = Math.floor(Math.min(b.qtyCartons, cumAhead - demandX * sisaHari))
    if (surplus <= 0) continue

    let best: { qty: number; impact: number; y: string; km: number } | null = null
    for (const w of input.warehouses) {
      if (w.code === b.warehouseCode) continue
      const demandY = demand.get(key(w.code, b.skuCode)) ?? 0
      if (demandY <= 0) continue
      const kY = key(w.code, b.skuCode)
      if (!remaining.has(kY)) {
        const stokY = stock.get(kY) ?? 0
        remaining.set(kY, stokY / demandY >= COVER_DAYS_TARGET ? 0 : Math.ceil(COVER_DAYS_TARGET * demandY - stokY))
      }
      const defisit = remaining.get(kY)!
      if (defisit <= 0) continue
      const qty = Math.min(surplus, defisit, Math.floor(demandY * sisaHari))
      if (qty <= 0) continue
      const km = input.distanceKm(b.warehouseCode, w.code)
      const impact = qty * s.unitCostRp - qty * km * TRANSPORT_COST_PER_CARTON_KM
      if (impact > 0 && (best === null || impact > best.impact)) best = { qty, impact, y: w.code, km }
    }
    if (!best) continue
    const kY = key(best.y, b.skuCode)
    remaining.set(kY, remaining.get(kY)! - best.qty)
    const kX = key(b.warehouseCode, b.skuCode)
    plannedOut.set(kX, (plannedOut.get(kX) ?? 0) + best.qty)

    const habis = demandX > 0 ? `${Math.floor(cumAhead / demandX)} hari` : 'waktu yang tidak terbatas (tanpa permintaan)'
    out.push({
      kind: 'mutasi',
      warehouseCode: b.warehouseCode,
      title: `Pindahkan ${best.qty} karton ${s.name} (batch ${b.id}) ke Gudang ${name(best.y)}`,
      path: `${place(b.warehouseCode)} → ${place(best.y)} · ±${best.km} km · ±${transferHours(best.km)} jam`,
      toWarehouseCode: best.y,
      reason: `Sisa umur ${sisaHari} hari; di ${name(b.warehouseCode)} baru habis dalam ${habis}.`,
      impactRp: Math.round(best.impact),
      batch: { id: b.id, daysLeft: sisaHari, status },
    })
  }
  return out
}

function rute(input: AdvisorInput, { place }: Namer): Advice[] {
  const meta = new Map(input.routes.map((r) => [r.routeId, r]))
  return slowestRoutes(input.routes, input.routes.length)
    .filter((r) => r.delayPct > LATE_ROUTE_THRESHOLD)
    .map((r) => {
      const m = meta.get(r.routeId)!
      return {
        kind: 'rute' as const,
        warehouseCode: m.warehouseCode,
        routeId: m.routeId,
        title: `Rute ${placeLabel('', m.factoryName, m.factoryCity)} → ${place(m.warehouseCode)} rata-rata ${Math.round(r.delayPct * 100)}% lebih lambat dari target`,
        reason: `Rata-rata ${numId(m.avgHours)} jam vs target ${numId(m.targetHours)} jam, ${m.trips30d} perjalanan dalam 30 hari.`,
        impactRp: Math.round((m.avgHours - m.targetHours) * m.trips30d * TRUCK_COST_PER_HOUR),
      }
    })
}

function suhu(input: AdvisorInput, name: (code: string) => string): Advice[] {
  return input.zones
    .filter((z) => z.status === 'menyimpang')
    .map((z) => ({
      kind: 'suhu' as const,
      warehouseCode: z.warehouseCode,
      zone: z.zone,
      title: `Cek cold room ${z.zone} di Gudang ${name(z.warehouseCode)}`,
      reason: 'Suhu di luar rentang lebih dari 30 menit dalam 24 jam terakhir.',
      impactRp: Math.round(z.batchValueRp),
    }))
}

/**
 * Defrost yang jatuh di jam bongkar truk: satu saran per ruang (bentrokan kedua masuk alasan).
 * Rupiah = nilai semua stok di ruang itu, seperti saran suhu.
 */
function defrost(input: AdvisorInput, name: (code: string) => string): Advice[] {
  const all = input.defrost ?? []
  const out: Advice[] = []
  for (const z of input.zones) {
    const room = all.filter((e) => e.warehouseCode === z.warehouseCode && e.zone === z.zone)
    const other = all.filter((e) => e.warehouseCode === z.warehouseCode && e.zone !== z.zone)
    const moves = defrostMoves(room, other)
    if (moves.length === 0) continue
    const arrow = (m: { from: string; to: string | null }) => (m.to ? `${m.from} → ${m.to}` : `${m.from} ke luar jam bongkar`)
    const [first, ...more] = moves
    const also = more.map((m) => ` Jadwal ${m.from} juga bentrok → ${m.to ?? 'di luar jam bongkar'}.`).join('')
    out.push({
      kind: 'defrost',
      warehouseCode: z.warehouseCode,
      zone: z.zone,
      title: `Geser defrost ruang ${z.zone} Gudang ${name(z.warehouseCode)} ${arrow(first)}`,
      reason: `Bongkar truk membuka pintu cold room; defrost di jam itu membuat suhu mudah lepas.${also}`,
      impactRp: Math.round(z.batchValueRp),
    })
  }
  return out
}

function kuota(input: AdvisorInput, name: (code: string) => string): Advice[] {
  const out: Advice[] = []
  for (const w of input.warehouses) {
    const rows = input.occupancyNext7.filter((o) => o.warehouseCode === w.code)
    if (rows.length === 0) continue
    const used = rows.reduce((a, r) => a + r.used, 0)
    if (used / (rows.length * MAX_TRUCKS_PER_DAY) < QUOTA_BUSY_THRESHOLD) continue
    const full = rows.filter((r) => r.used >= MAX_TRUCKS_PER_DAY).length
    const loosest = rows.reduce((a, r) => (r.date < a.date && r.used <= a.used) || r.used < a.used ? r : a)
    const allFull = loosest.used >= MAX_TRUCKS_PER_DAY
    out.push({
      kind: 'kuota',
      warehouseCode: w.code,
      title: allFull
        ? `Semua ${rows.length} hari ke depan penuh — kurangi kiriman atau buka slot tambahan`
        : `Geser kiriman pabrik untuk Gudang ${name(w.code)} ke ${formatTanggal(loosest.date)}`,
      reason: `${allFull ? `Gudang ${name(w.code)}: ` : ''}${full} dari ${rows.length} hari ke depan sudah penuh ${MAX_TRUCKS_PER_DAY}/${MAX_TRUCKS_PER_DAY}.`,
      impactRp: full * DEMURRAGE_COST_PER_NIGHT,
    })
  }
  return out
}

function akurasi(input: AdvisorInput, name: (code: string) => string): Advice[] {
  const cost = new Map(input.skus.map((s) => [s.code, s.unitCostRp]))
  const out: Advice[] = []
  for (const w of input.warehouses) {
    const rows = input.cycleCounts.filter((c) => c.warehouseCode === w.code)
    if (rows.length === 0) continue
    const acc = stockAccuracy(rows)
    if (acc >= ACCURACY_THRESHOLD) continue
    const impact = rows.reduce((a, c) => a + Math.abs(c.systemQty - c.physicalQty) * (cost.get(c.skuCode) ?? 0), 0)
    out.push({
      kind: 'akurasi',
      warehouseCode: w.code,
      title: `Jadwalkan cycle count ulang di Gudang ${name(w.code)}`,
      reason: `Akurasi stok ${pctId(acc * 100)}% (di bawah ${Math.round(ACCURACY_THRESHOLD * 100)}%).`,
      impactRp: Math.round(impact),
    })
  }
  return out
}

/**
 * Kunci tetap satu saran: sama dari hari ke hari selama tindakannya sama (angka Rupiah, jumlah karton,
 * atau jam defrost boleh berubah). Dipakai log "dikerjakan/selesai" per sesi.
 *   mutasi:B-0078:SDA>SBY · rute:GRS-KJY · suhu:MJK:frozen · defrost:KJY:frozen · kuota:KJY · akurasi:SDA
 */
export function adviceKey(a: Advice): string {
  switch (a.kind) {
    case 'mutasi': return `mutasi:${a.batch?.id ?? '?'}:${a.warehouseCode}>${a.toWarehouseCode ?? '?'}`
    case 'rute': return `rute:${a.routeId ?? a.warehouseCode}`
    case 'suhu':
    case 'defrost': return `${a.kind}:${a.warehouseCode}:${a.zone ?? '?'}`
    case 'kuota':
    case 'akurasi': return `${a.kind}:${a.warehouseCode}`
  }
}

/** Saran tindakan berbasis aturan, urut dampak Rupiah menurun, maks. 6 kartu. */
export function buildAdvice(input: AdvisorInput): Advice[] {
  const wh = new Map(input.warehouses.map((w) => [w.code, w]))
  const name = (code: string) => wh.get(code)?.name ?? code
  const place = (code: string) => placeLabel('Gudang', name(code), wh.get(code)?.city)
  const n: Namer = { name, place }
  return [
    ...mutasi(input, n), ...suhu(input, name), ...defrost(input, name), ...kuota(input, name), ...rute(input, n), ...akurasi(input, name),
  ]
    .sort((a, b) =>
      b.impactRp - a.impactRp
      || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
      || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0))
    .slice(0, MAX_CARDS)
}

