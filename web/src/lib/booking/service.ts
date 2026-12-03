import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { attempts, bookings, distances, rejections, shipments, warehouses } from '@/lib/db/schema'
import { findAlternatives, type Alternative } from '@/lib/domain/alternatives'
import { gatePass } from '@/lib/domain/gatepass'
import { normalizePhone } from '@/lib/domain/phone'
import { normalizePlate, plateError } from '@/lib/domain/plate'
import { addDays, formatTanggal } from '@/lib/domain/dates'
import {
  BOOKING_HORIZON_DAYS, MAX_TRUCKS_PER_DAY, SESSION_DAILY_ATTEMPT_LIMIT,
  SJ_WINDOW_AFTER_DAYS, SJ_WINDOW_BEFORE_DAYS,
} from '@/lib/domain/constants'

export type BookingRow = typeof bookings.$inferSelect

export type BookingStatus = 'terjadwal' | 'tiba' | 'selesai' | 'tidak_datang'
export const BOOKING_STATUSES: readonly BookingStatus[] = ['terjadwal', 'tiba', 'selesai', 'tidak_datang']

export type BookingInput = {
  driverName: string
  phone: string
  warehouseCode: string
  date: string
  plate: string
  sjCode: string
  photoTruckKey: string
  photoDocKey?: string
}

export type InvalidReason =
  | 'sj_not_found' | 'sj_other_warehouse' | 'sj_date_mismatch' | 'sj_used'
  | 'plate_invalid' | 'plate_duplicate' | 'date_out_of_range' | 'phone_invalid'

export type BookingResult =
  | { result: 'accepted'; booking: BookingRow; duplicate: boolean }
  | { result: 'rejected_quota'; alternatives: Alternative[] }
  | { result: 'invalid'; reason: InvalidReason; message: string }
  | { result: 'rate_limited' }

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Q = typeof db | Tx

const isDemo = () => process.env.DEMO_MODE === 'true'
/** Di mode non-demo semua booking berada di satu buku bersama. */
export const effectiveScope = (scope: string) => (isDemo() ? scope : 'shared')
/** Okupansi = data seed/bersama ∪ sandbox pengunjung. */
const visibleScopes = (scope: string) => Array.from(new Set(['shared', scope]))

export { normalizePlate }
const plateSql = sql`upper(regexp_replace(trim(${bookings.plate}), '\\s+', ' ', 'g'))`

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const isRealDate = (d: string) => DATE_RE.test(d) && addDays(d, 0) === d
const dayDiff = (a: string, b: string) =>
  Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000)

const invalid = (reason: InvalidReason, message: string): BookingResult => ({ result: 'invalid', reason, message })

function pgErrorCode(e: unknown): string | undefined {
  for (let cur: unknown = e; cur && typeof cur === 'object'; cur = (cur as { cause?: unknown }).cause) {
    const code = (cur as { code?: unknown }).code
    if (typeof code === 'string') return code
  }
  return undefined
}

async function warehouseName(q: Q, code: string): Promise<string> {
  const [w] = await q.select({ name: warehouses.name }).from(warehouses).where(eq(warehouses.code, code))
  return w?.name ?? code
}

async function usedSlots(q: Q, scope: string, warehouseCode: string, date: string): Promise<Set<number>> {
  const rows = await q.select({ slot: bookings.slot }).from(bookings).where(and(
    eq(bookings.warehouseCode, warehouseCode), eq(bookings.date, date),
    inArray(bookings.scope, visibleScopes(scope)),
  ))
  return new Set(rows.map((r) => r.slot))
}

export async function getOccupancy(
  scope: string, warehouseCode: string, date: string,
): Promise<{ used: number; capacity: typeof MAX_TRUCKS_PER_DAY }> {
  const used = await usedSlots(db, effectiveScope(scope), warehouseCode, date)
  return { used: used.size, capacity: MAX_TRUCKS_PER_DAY }
}

async function rejectQuota(
  tx: Tx, scope: string, input: BookingInput, plate: string, today: string, sjPlannedDate: string,
): Promise<BookingResult> {
  const { warehouseCode, date } = input
  await tx.insert(rejections).values({
    scope, warehouseCode, date, plate, driverName: input.driverName.trim(), reason: 'kuota_penuh',
  })
  // berurutan: satu koneksi transaksi tidak boleh menjalankan query paralel
  const occ = await tx.select({ w: bookings.warehouseCode, d: bookings.date, s: bookings.slot })
    .from(bookings).where(and(
      inArray(bookings.scope, visibleScopes(scope)),
      gte(bookings.date, date), lte(bookings.date, addDays(date, 3)),
    ))
  const whs = await tx.select({ code: warehouses.code }).from(warehouses).orderBy(asc(warehouses.code))
  const dist = await tx.select().from(distances)
  const km = new Map(dist.map((r) => [`${r.fromCode}|${r.toCode}`, Number(r.km)]))
  const alternatives = findAlternatives({
    warehouseCode, date, today,
    occupied: new Set(occ.map((r) => `${r.w}|${r.d}|${r.s}`)),
    distances: (a, b) => km.get(`${a}|${b}`) ?? km.get(`${b}|${a}`) ?? Number.POSITIVE_INFINITY,
    warehouses: whs.map((w) => w.code),
    // opsi utama harus tetap sah untuk surat jalan yang sama → daftar ulang langsung bisa
    utamaMaxDate: addDays(sjPlannedDate, SJ_WINDOW_AFTER_DAYS),
  })
  return { result: 'rejected_quota', alternatives }
}

/**
 * Daftarkan truk dalam satu transaksi. Urutan: kuota percobaan → tanggal & nomor →
 * idempotensi SJ → validasi SJ → plat ganda → kuota slot → insert.
 * Kunci advisory per gudang|tanggal diambil sebelum idempotensi/plat/slot sehingga
 * pemeriksaan itu bebas balapan; batasan unik di tabel adalah jaring pengaman.
 */
export async function createBooking(
  input: BookingInput, ctx: { scope: string; today: string },
): Promise<BookingResult> {
  const demo = isDemo()
  const scope = effectiveScope(ctx.scope)
  const { today } = ctx

  return db.transaction(async (tx) => {
    // 1. kuota percobaan per sesi per hari (selalu dihitung, hanya ditegakkan di DEMO_MODE)
    const [att] = await tx.insert(attempts).values({ scope, day: today, count: 1 })
      .onConflictDoUpdate({ target: [attempts.scope, attempts.day], set: { count: sql`${attempts.count} + 1` } })
      .returning({ count: attempts.count })
    if (demo && att.count > SESSION_DAILY_ATTEMPT_LIMIT) return { result: 'rate_limited' }

    // 2. tanggal & nomor
    const { warehouseCode, date } = input
    if (!isRealDate(date) || date < today || date > addDays(today, BOOKING_HORIZON_DAYS)) {
      return invalid('date_out_of_range', 'Tanggal harus antara hari ini dan 14 hari ke depan.')
    }
    const phone = normalizePhone(input.phone)
    if (!phone) return invalid('phone_invalid', 'Nomor WhatsApp tidak valid.')
    const plateMsg = plateError(input.plate)
    if (plateMsg) return invalid('plate_invalid', plateMsg)

    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${warehouseCode}|${date}`}))`)

    // 3. kirim ulang SJ yang sama di scope ini → booking yang sama
    const sjCode = input.sjCode.trim().toUpperCase()
    const findOwn = async () => (await tx.select().from(bookings)
      .where(and(eq(bookings.scope, scope), eq(bookings.sjCode, sjCode))).limit(1))[0]
    const own = await findOwn()
    if (own) return { result: 'accepted', booking: own, duplicate: true }

    // 4. validasi SJ
    const [sj] = await tx.select().from(shipments).where(eq(shipments.sjCode, sjCode))
    if (!sj) return invalid('sj_not_found', 'Kode booking tidak ditemukan.')
    if (sj.warehouseCode !== warehouseCode) {
      return invalid('sj_other_warehouse', `Kode ini untuk Gudang ${await warehouseName(tx, sj.warehouseCode)}.`)
    }
    const shift = dayDiff(date, sj.plannedDate)
    if (shift < -SJ_WINDOW_BEFORE_DAYS || shift > SJ_WINDOW_AFTER_DAYS) {
      return invalid('sj_date_mismatch',
        `Tanggal tidak sesuai jadwal kirim (rencana ${formatTanggal(sj.plannedDate)}, bisa mundur sampai ${SJ_WINDOW_AFTER_DAYS} hari).`)
    }
    const [usedSj] = await tx.select({ id: bookings.id }).from(bookings)
      .where(and(eq(bookings.sjCode, sjCode), inArray(bookings.scope, visibleScopes(scope)))).limit(1)
    if (usedSj) return invalid('sj_used', 'Kode booking ini sudah dipakai.')

    // 5. plat ganda di gudang + tanggal yang sama
    const plate = normalizePlate(input.plate)
    const [samePlate] = await tx.select({ id: bookings.id }).from(bookings).where(and(
      eq(bookings.warehouseCode, warehouseCode), eq(bookings.date, date),
      inArray(bookings.scope, visibleScopes(scope)), sql`${plateSql} = ${plate}`,
    )).limit(1)
    if (samePlate) {
      return invalid('plate_duplicate',
        `Truk ${plate} sudah terdaftar di Gudang ${await warehouseName(tx, warehouseCode)} tanggal ini.`)
    }

    // 6–7. slot kosong terkecil; satu kali coba ulang bila batasan unik tetap kena
    for (let attempt = 0; attempt < 2; attempt++) {
      const used = await usedSlots(tx, scope, warehouseCode, date)
      const slot = ([1, 2] as const).find((s) => !used.has(s))
      if (!slot) break
      try {
        const [booking] = await tx.transaction((sp) => sp.insert(bookings).values({
          scope, warehouseCode, date, slot, sjCode,
          driverName: input.driverName.trim(), phone, plate,
          photoTruckKey: input.photoTruckKey, photoDocKey: input.photoDocKey ?? null,
          gatePass: gatePass(warehouseCode, date, slot), status: 'terjadwal', waStatus: 'pratinjau',
        }).returning())
        return { result: 'accepted', booking, duplicate: false }
      } catch (e) {
        if (pgErrorCode(e) !== '23505') throw e
        const dup = await findOwn()
        if (dup) return { result: 'accepted', booking: dup, duplicate: true }
      }
    }
    return rejectQuota(tx, scope, input, plate, today, sj.plannedDate)
  })
}

/** Transisi yang sah: dari status apa saja sebuah status boleh dicapai. */
export const STATUS_FROM: Record<BookingStatus, readonly BookingStatus[]> = {
  terjadwal: [],
  tiba: ['terjadwal'],
  tidak_datang: ['terjadwal'],
  selesai: ['tiba'],
}

export type SetStatusResult =
  | { result: 'ok'; row: BookingRow }
  | { result: 'not_found' }
  | { result: 'conflict'; current: BookingStatus }

/**
 * Ubah status booking milik scope pemanggil. Update bersyarat (status asal harus sah)
 * agar klik ganda / tab basi tidak bisa menimpa status, mis. tiba → tidak_datang.
 */
export async function setBookingStatus(
  id: string, scope: string, status: BookingStatus,
): Promise<SetStatusResult> {
  if (!BOOKING_STATUSES.includes(status)) throw new Error(`status tidak dikenal: ${status}`)
  const own = and(eq(bookings.id, id), eq(bookings.scope, effectiveScope(scope)))
  const from = STATUS_FROM[status]
  if (from.length) {
    const [row] = await db.update(bookings).set({ status })
      .where(and(own, inArray(bookings.status, [...from])))
      .returning()
    if (row) return { result: 'ok', row }
  }
  const [cur] = await db.select({ status: bookings.status }).from(bookings).where(own)
  if (!cur) return { result: 'not_found' }
  return { result: 'conflict', current: cur.status as BookingStatus }
}

export async function listBookings(
  scope: string, from: string, to: string, warehouseCode?: string,
): Promise<BookingRow[]> {
  return db.select().from(bookings).where(and(
    inArray(bookings.scope, visibleScopes(effectiveScope(scope))),
    gte(bookings.date, from), lte(bookings.date, to),
    warehouseCode ? eq(bookings.warehouseCode, warehouseCode) : undefined,
  )).orderBy(asc(bookings.date), asc(bookings.warehouseCode), asc(bookings.slot), asc(bookings.createdAt))
}
