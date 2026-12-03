import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import path from 'node:path'
import { and, asc, eq, sql } from 'drizzle-orm'
import { db, pool } from '@/lib/db/client'
import { loadSeed } from '@/lib/db/seed'
import * as t from '@/lib/db/schema'
import {
  createBooking, getOccupancy, listBookings, setBookingStatus,
  type BookingInput, type BookingResult,
} from '@/lib/booking/service'

const SEED = path.resolve(__dirname, '../../../pipeline/out/seed')
const TODAY = '2026-11-27'
const TOMORROW = '2026-11-28'

const demoSjs = new Map<string, string>()
const demoSj = (wh: string) => {
  const sj = demoSjs.get(wh)
  if (!sj) throw new Error(`tidak ada SJ demo untuk ${wh}`)
  return sj
}

/** SJ non-demo ke-i untuk gudang & tanggal rencana tertentu yang belum dipakai booking mana pun. */
async function futureSj(wh: string, i: number, date = TODAY): Promise<string> {
  const rows = await db.select({ sj: t.shipments.sjCode }).from(t.shipments)
    .where(and(
      eq(t.shipments.warehouseCode, wh), eq(t.shipments.plannedDate, date), eq(t.shipments.demo, false),
      sql`not exists (select 1 from bookings b where b.sj_code = ${t.shipments.sjCode})`,
    ))
    .orderBy(asc(t.shipments.sjCode))
  if (!rows[i]) throw new Error(`SJ ke-${i} untuk ${wh} ${date} tidak ada`)
  return rows[i].sj
}

const input = (over: Partial<BookingInput> = {}): BookingInput => ({
  driverName: 'Budi Santoso', phone: '0812-3456-6789', warehouseCode: 'SDA', date: TODAY,
  plate: 'L 1234 XY', sjCode: 'SJ-X', photoTruckKey: 'uploads/truck.jpg', ...over,
})
const ctx = (scope: string) => ({ scope, today: TODAY })

const countRejectionsToday = async (wh: string) =>
  Number((await db.select({ n: sql<number>`count(*)` }).from(t.rejections)
    .where(and(eq(t.rejections.warehouseCode, wh), eq(t.rejections.date, TODAY),
      sql`${t.rejections.createdAt} > now() - interval '1 hour'`)))[0].n)

function accepted(r: BookingResult) {
  if (r.result !== 'accepted') throw new Error(`diharapkan accepted, dapat ${JSON.stringify(r)}`)
  return r
}

describe('booking service', () => {
  const prevDemo = process.env.DEMO_MODE

  beforeEach(async () => {
    expect(process.env.DATABASE_URL).toMatch(/control_tower_test/)
    delete process.env.DEMO_MODE
    await loadSeed(SEED, TODAY)
    demoSjs.clear()
    for (const r of await db.select().from(t.shipments).where(eq(t.shipments.demo, true))) {
      demoSjs.set(r.warehouseCode, r.sjCode)
    }
  })
  afterEach(() => {
    if (prevDemo === undefined) delete process.env.DEMO_MODE
    else process.env.DEMO_MODE = prevDemo
  })

  it('SDA sisa 1 slot → diterima slot 2', async () => {
    const r = await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('shared'))
    expect(r).toMatchObject({
      result: 'accepted', duplicate: false,
      booking: {
        slot: 2, gatePass: 'GP-SDA-271126-2', scope: 'shared', status: 'terjadwal', waStatus: 'pratinjau',
        phone: '6281234566789', photoTruckKey: 'uploads/truck.jpg', photoDocKey: null, plate: 'L 1234 XY',
      },
    })
    expect(await getOccupancy('shared', 'SDA', TODAY)).toEqual({ used: 2, capacity: 2 })
  })

  it('MJK hari ini kosong → slot terkecil (1)', async () => {
    const r = accepted(await createBooking(
      input({ warehouseCode: 'MJK', date: TODAY, sjCode: demoSj('MJK') }), ctx('shared')))
    expect(r.booking).toMatchObject({ slot: 1, gatePass: 'GP-MJK-271126-1' })
  })

  it('KJY penuh → ditolak + alternatif + tercatat', async () => {
    const r = await createBooking(input({ warehouseCode: 'KJY', sjCode: demoSj('KJY'), plate: 'n 99 zz' }), ctx('shared'))
    expect(r.result).toBe('rejected_quota')
    if (r.result !== 'rejected_quota') return
    expect(await countRejectionsToday('KJY')).toBe(1)
    const [rej] = await db.select().from(t.rejections)
      .where(and(eq(t.rejections.warehouseCode, 'KJY'), sql`${t.rejections.createdAt} > now() - interval '1 hour'`))
    expect(rej).toMatchObject({ scope: 'shared', date: TODAY, plate: 'N 99 ZZ', driverName: 'Budi Santoso', reason: 'kuota_penuh' })
    // KJY besok juga 2/2 → utama mulai today+2; cadangan = gudang lain hari ini yang masih punya slot
    expect(r.alternatives.length).toBeGreaterThanOrEqual(2)
    expect(r.alternatives.length).toBeLessThanOrEqual(3)
    const utama = r.alternatives.filter((a) => a.kind === 'utama')
    expect(utama.length).toBeGreaterThanOrEqual(2)
    for (const a of utama) {
      expect(a.warehouseCode).toBe('KJY')
      expect(a.date > TOMORROW).toBe(true)
      expect(a.date <= '2026-11-30').toBe(true) // SJ demo KJY rencana hari ini → maks. +3
    }
    const cad = r.alternatives.find((a) => a.kind === 'cadangan')
    if (cad) {
      expect(cad.date).toBe(TODAY)
      expect(['SDA', 'MJK', 'SBY']).toContain(cad.warehouseCode)
    }
    // tidak ada booking baru
    expect(await getOccupancy('shared', 'KJY', TODAY)).toEqual({ used: 2, capacity: 2 })
  })

  it('alternatif memakai okupansi shared ∪ scope', async () => {
    process.env.DEMO_MODE = 'true'
    // s1 mengisi SDA hari ini (sisa 1) → cadangan untuk KJY tidak boleh SDA@hari ini slot 2
    accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s1')))
    const r = await createBooking(input({ warehouseCode: 'KJY', sjCode: demoSj('KJY'), plate: 'N 1 A' }), ctx('s1'))
    if (r.result !== 'rejected_quota') throw new Error(JSON.stringify(r))
    expect(r.alternatives).not.toContainEqual(expect.objectContaining({ warehouseCode: 'SDA', date: TODAY }))
  })

  it('dua request serentak untuk slot terakhir → tepat satu diterima (20×)', async () => {
    const sjA = await futureSj('SDA', 0)
    const sjB = await futureSj('SDA', 1)
    for (let i = 0; i < 20; i++) {
      const [a, b] = await Promise.all([
        createBooking(input({ warehouseCode: 'SDA', sjCode: sjA, plate: 'L 1 A' }), ctx('shared')),
        createBooking(input({ warehouseCode: 'SDA', sjCode: sjB, plate: 'L 2 B' }), ctx('shared')),
      ])
      expect([a.result, b.result].sort(), `iterasi ${i}`).toEqual(['accepted', 'rejected_quota'])
      const won = accepted(a.result === 'accepted' ? a : b)
      expect(won.booking.slot).toBe(2)
      expect(await getOccupancy('shared', 'SDA', TODAY)).toEqual({ used: 2, capacity: 2 })
      await db.delete(t.bookings).where(eq(t.bookings.id, won.booking.id))
    }
  })

  it('advisory lock gudang|tanggal benar-benar diambil sebelum menghitung slot', async () => {
    const holder = await pool.connect()
    try {
      await holder.query('BEGIN')
      await holder.query(`select pg_advisory_xact_lock(hashtext('SDA|${TODAY}'))`)
      let done = false
      const p = createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('shared'))
        .then((r) => { done = true; return r })
      await new Promise((res) => setTimeout(res, 400))
      expect(done).toBe(false)
      await holder.query('COMMIT')
      expect((await p).result).toBe('accepted')
    } finally {
      holder.release()
    }
  })

  it('kirim ulang SJ yang sama → booking yang sama (Review Focus 2)', async () => {
    process.env.DEMO_MODE = 'true'
    const a = accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s1')))
    const b = await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s1'))
    expect(b).toMatchObject({ result: 'accepted', duplicate: true, booking: { id: a.booking.id } })
    expect(await getOccupancy('s1', 'SDA', TODAY)).toEqual({ used: 2, capacity: 2 })
  })

  it('kirim ulang serentak SJ yang sama → satu booking, satu duplicate', async () => {
    const sj = demoSj('SDA')
    const [a, b] = await Promise.all([
      createBooking(input({ warehouseCode: 'SDA', sjCode: sj }), ctx('shared')),
      createBooking(input({ warehouseCode: 'SDA', sjCode: sj }), ctx('shared')),
    ])
    const ra = accepted(a)
    const rb = accepted(b)
    expect([ra.duplicate, rb.duplicate].sort()).toEqual([false, true])
    expect(ra.booking.id).toBe(rb.booking.id)
  })

  it('SJ yang sudah dipakai booking shared → sj_used (sandbox)', async () => {
    const sj = demoSj('SDA')
    accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: sj }), ctx('shared')))
    process.env.DEMO_MODE = 'true'
    const r = await createBooking(input({ warehouseCode: 'SDA', sjCode: sj }), ctx('s1'))
    expect(r).toEqual({ result: 'invalid', reason: 'sj_used', message: 'Kode booking ini sudah dipakai.' })
  })

  it('SJ seed yang sudah dibooking → sj_used', async () => {
    const [seeded] = await db.select().from(t.bookings)
      .where(and(eq(t.bookings.warehouseCode, 'SBY'), eq(t.bookings.date, TODAY)))
    const r = await createBooking(input({ warehouseCode: 'SBY', sjCode: seeded.sjCode }), ctx('shared'))
    // non-demo: scope shared sama dengan booking seed → idempoten, bukan sj_used
    expect(r).toMatchObject({ result: 'accepted', duplicate: true, booking: { id: seeded.id } })
    process.env.DEMO_MODE = 'true'
    const r2 = await createBooking(input({ warehouseCode: 'SBY', sjCode: seeded.sjCode }), ctx('s9'))
    expect(r2).toMatchObject({ result: 'invalid', reason: 'sj_used' })
  })

  it('plat ganda gudang & tanggal sama ditolak (Review Focus 3)', async () => {
    const sjA = await futureSj('MJK', 0)
    const sjB = await futureSj('MJK', 1)
    accepted(await createBooking(input({ warehouseCode: 'MJK', sjCode: sjA, plate: 'W 1234 AB' }), ctx('shared')))
    const r = await createBooking(input({ warehouseCode: 'MJK', sjCode: sjB, plate: ' w  1234 ab ' }), ctx('shared'))
    expect(r).toEqual({
      result: 'invalid', reason: 'plate_duplicate',
      message: 'Truk W 1234 AB sudah terdaftar di Gudang Mojokerto tanggal ini.',
    })
    // plat seed (shared) juga dihitung di sandbox
    process.env.DEMO_MODE = 'true'
    const [seeded] = await db.select().from(t.bookings)
      .where(and(eq(t.bookings.warehouseCode, 'SBY'), eq(t.bookings.date, TODAY)))
    const sbySj = await futureSj('SBY', 0)
    const r2 = await createBooking(input({ warehouseCode: 'SBY', sjCode: sbySj, plate: seeded.plate.toLowerCase() }), ctx('s1'))
    expect(r2).toMatchObject({ result: 'invalid', reason: 'plate_duplicate' })
  })

  it('plat dengan bentuk atau kode wilayah salah ditolak di server', async () => {
    const sj = await futureSj('MJK', 2)
    for (const plate of ['1234 AB', 'X 1234 AB', 'W 12345 A']) {
      const r = await createBooking(input({ warehouseCode: 'MJK', sjCode: sj, plate }), ctx('shared'))
      expect(r, plate).toMatchObject({ result: 'invalid', reason: 'plate_invalid' })
    }
    // bentuk longgar tetap diterima dan disimpan baku
    const ok = accepted(await createBooking(input({ warehouseCode: 'MJK', sjCode: sj, plate: 'w9876xy' }), ctx('shared')))
    expect(ok.booking.plate).toBe('W 9876 XY')
  })

  it('sandbox: booking pengunjung s1 tidak terlihat oleh s2', async () => {
    process.env.DEMO_MODE = 'true'
    accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s1')))
    expect(await getOccupancy('s1', 'SDA', TODAY)).toEqual({ used: 2, capacity: 2 })
    expect(await getOccupancy('s2', 'SDA', TODAY)).toEqual({ used: 1, capacity: 2 })
    // s2 tetap bisa memakai slot terakhir dengan SJ yang sama (sandbox terpisah)
    const r = accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s2')))
    expect(r.booking).toMatchObject({ scope: 's2', slot: 2 })
    expect(await getOccupancy('shared', 'SDA', TODAY)).toEqual({ used: 1, capacity: 2 })
  })

  it('non-demo: scope pengunjung diabaikan, satu buku bersama', async () => {
    const r = accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s1')))
    expect(r.booking.scope).toBe('shared')
    expect(await getOccupancy('s2', 'SDA', TODAY)).toEqual({ used: 2, capacity: 2 })
  })

  it('SJ untuk gudang lain', async () => {
    const r = await createBooking(input({ warehouseCode: 'SDA', date: TOMORROW, sjCode: demoSj('MJK') }), ctx('shared'))
    expect(r).toEqual({ result: 'invalid', reason: 'sj_other_warehouse', message: 'Kode ini untuk Gudang Mojokerto.' })
  })

  it('SJ tidak ditemukan', async () => {
    const r = await createBooking(input({ sjCode: 'SJ-XXX-00000' }), ctx('shared'))
    expect(r).toEqual({ result: 'invalid', reason: 'sj_not_found', message: 'Kode booking tidak ditemukan.' })
  })

  it('SJ jendela rencana −1 s.d. +3 hari', async () => {
    const sj = demoSj('MJK') // rencana 2026-11-28
    const minus1 = await createBooking(input({ warehouseCode: 'MJK', date: TODAY, sjCode: sj }), ctx('shared'))
    expect(minus1.result).toBe('accepted')
    // +2 dan +3 diterima (penjadwalan ulang karena kuota penuh)
    const plus2 = await createBooking(input({
      warehouseCode: 'MJK', date: '2026-11-30', sjCode: await futureSj('MJK', 0, '2026-11-28'), plate: 'W 2 A',
    }), ctx('shared'))
    expect(plus2.result).toBe('accepted')
    const plus3 = await createBooking(input({
      warehouseCode: 'MJK', date: '2026-12-01', sjCode: await futureSj('MJK', 0, '2026-11-28'), plate: 'W 3 A',
    }), ctx('shared'))
    expect(plus3.result).toBe('accepted')
    // +4 ditolak
    const plus4 = await createBooking(input({
      warehouseCode: 'MJK', date: '2026-12-02', sjCode: await futureSj('MJK', 0, '2026-11-28'), plate: 'W 4 A',
    }), ctx('shared'))
    expect(plus4).toEqual({
      result: 'invalid', reason: 'sj_date_mismatch',
      message: 'Tanggal tidak sesuai jadwal kirim (rencana Sabtu, 28 Nov 2026, bisa mundur sampai 3 hari).',
    })
    // −2 ditolak
    const far = await futureSj('MJK', 0, '2026-11-30')
    const minus2 = await createBooking(input({ warehouseCode: 'MJK', date: TOMORROW, sjCode: far, plate: 'W 9 Q' }), ctx('shared'))
    expect(minus2).toEqual({
      result: 'invalid', reason: 'sj_date_mismatch',
      message: 'Tanggal tidak sesuai jadwal kirim (rencana Senin, 30 Nov 2026, bisa mundur sampai 3 hari).',
    })
  })

  it('alternatif utama tidak melewati rencana SJ +3', async () => {
    // isi KJY 30 Nov sampai penuh, lalu daftar ke KJY 30 Nov dengan SJ rencana hari ini (+3)
    const { used } = await getOccupancy('shared', 'KJY', '2026-11-30')
    for (let i = used; i < 2; i++) {
      accepted(await createBooking(input({
        warehouseCode: 'KJY', date: '2026-11-30', sjCode: await futureSj('KJY', 0, '2026-11-30'), plate: `N 30 ${'AB'[i]}`,
      }), ctx('shared')))
    }
    expect(await getOccupancy('shared', 'KJY', '2026-11-30')).toMatchObject({ used: 2 })
    const r = await createBooking(input({
      warehouseCode: 'KJY', date: '2026-11-30', sjCode: await futureSj('KJY', 0, TODAY), plate: 'N 30 C',
    }), ctx('shared'))
    if (r.result !== 'rejected_quota') throw new Error(JSON.stringify(r))
    // 1–3 Des masih kosong, tetapi di luar jendela SJ → tidak ditawarkan
    expect(r.alternatives.filter((a) => a.kind === 'utama')).toEqual([])
    expect(r.alternatives.every((a) => a.kind === 'cadangan' && a.date === '2026-11-30')).toBe(true)
  })

  it('tanggal lampau / > 14 hari', async () => {
    const msg = { result: 'invalid', reason: 'date_out_of_range', message: 'Tanggal harus antara hari ini dan 14 hari ke depan.' }
    expect(await createBooking(input({ date: '2026-11-26', sjCode: demoSj('SDA') }), ctx('shared'))).toEqual(msg)
    expect(await createBooking(input({ date: '2026-12-12', sjCode: demoSj('SDA') }), ctx('shared'))).toEqual(msg)
    expect(await createBooking(input({ date: 'besok', sjCode: demoSj('SDA') }), ctx('shared'))).toEqual(msg)
    // batas atas inklusif: today+14 lolos validasi tanggal (gagal di SJ, bukan di tanggal)
    const edge = await createBooking(input({ date: '2026-12-11', sjCode: demoSj('SDA') }), ctx('shared'))
    expect(edge).toMatchObject({ result: 'invalid', reason: 'sj_date_mismatch' })
  })

  it('nomor WhatsApp tidak valid', async () => {
    const r = await createBooking(input({ phone: '12345', sjCode: demoSj('SDA') }), ctx('shared'))
    expect(r).toEqual({ result: 'invalid', reason: 'phone_invalid', message: 'Nomor WhatsApp tidak valid.' })
  })

  it('batas 20 percobaan per sesi di DEMO_MODE', async () => {
    process.env.DEMO_MODE = 'true'
    for (let i = 0; i < 20; i++) {
      const r = await createBooking(input({ date: '2020-01-01' }), ctx('s1'))
      expect(r.result, `percobaan ${i + 1}`).toBe('invalid')
    }
    const r21 = await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s1'))
    expect(r21).toEqual({ result: 'rate_limited' })
    expect(await getOccupancy('s1', 'SDA', TODAY)).toEqual({ used: 1, capacity: 2 })
    // sesi lain tidak terdampak
    expect((await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s2'))).result).toBe('accepted')
    const [a] = await db.select().from(t.attempts).where(and(eq(t.attempts.scope, 's1'), eq(t.attempts.day, TODAY)))
    expect(a.count).toBe(21)
  })

  it('tanpa DEMO_MODE tidak ada batas percobaan', async () => {
    for (let i = 0; i < 21; i++) await createBooking(input({ date: '2020-01-01' }), ctx('shared'))
    expect((await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('shared'))).result).toBe('accepted')
  })

  it('listBookings: shared ∪ scope, rentang tanggal, filter gudang, terurut', async () => {
    process.env.DEMO_MODE = 'true'
    accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s1')))
    const s1 = await listBookings('s1', TODAY, TODAY)
    const s2 = await listBookings('s2', TODAY, TODAY)
    expect(s1.length).toBe(s2.length + 1)
    expect(s2.every((b) => b.scope === 'shared')).toBe(true)
    // seed hari ini: KJY 2, SDA 1, MJK 0, SBY 1
    expect(s2.length).toBe(4)
    const keys = s1.map((b) => `${b.date}|${b.warehouseCode}|${b.slot}`)
    expect(keys).toEqual([...keys].sort())
    const sda = await listBookings('s1', TODAY, TOMORROW, 'SDA')
    expect(sda.every((b) => b.warehouseCode === 'SDA' && b.date >= TODAY && b.date <= TOMORROW)).toBe(true)
    expect(sda.filter((b) => b.date === TODAY).map((b) => b.slot)).toEqual([1, 2])
  })

  it('setBookingStatus hanya mengubah booking milik scope', async () => {
    process.env.DEMO_MODE = 'true'
    const { booking } = accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA') }), ctx('s1')))
    const upd = await setBookingStatus(booking.id, 's1', 'tiba')
    expect(upd).toMatchObject({ result: 'ok', row: { id: booking.id, status: 'tiba' } })
    expect(await setBookingStatus(booking.id, 's2', 'selesai')).toEqual({ result: 'not_found' })
    const [row] = await db.select().from(t.bookings).where(eq(t.bookings.id, booking.id))
    expect(row.status).toBe('tiba')
    await expect(setBookingStatus(booking.id, 's1', 'hilang' as never)).rejects.toThrow()
  })

  it('setBookingStatus hanya mengizinkan terjadwal→tiba, terjadwal→tidak_datang, tiba→selesai', async () => {
    process.env.DEMO_MODE = 'true'
    const mk = async (wh: string, plate: string) =>
      accepted(await createBooking(input({ warehouseCode: wh, sjCode: demoSj(wh), plate }), ctx('s3'))).booking
    const a = await mk('SDA', 'L 1 AA')
    // terlarang dari terjadwal
    for (const to of ['selesai', 'terjadwal'] as const) {
      expect(await setBookingStatus(a.id, 's3', to)).toEqual({ result: 'conflict', current: 'terjadwal' })
    }
    expect(await setBookingStatus(a.id, 's3', 'tiba')).toMatchObject({ result: 'ok', row: { status: 'tiba' } })
    // dari tiba: hanya selesai
    for (const to of ['tiba', 'tidak_datang', 'terjadwal'] as const) {
      expect(await setBookingStatus(a.id, 's3', to)).toEqual({ result: 'conflict', current: 'tiba' })
    }
    expect(await setBookingStatus(a.id, 's3', 'selesai')).toMatchObject({ result: 'ok', row: { status: 'selesai' } })
    // status akhir tidak bisa diubah lagi
    for (const to of ['tiba', 'tidak_datang', 'selesai', 'terjadwal'] as const) {
      expect(await setBookingStatus(a.id, 's3', to)).toEqual({ result: 'conflict', current: 'selesai' })
    }
    const [row] = await db.select().from(t.bookings).where(eq(t.bookings.id, a.id))
    expect(row.status).toBe('selesai')
  })

  it('setBookingStatus terjadwal→tidak_datang lalu terkunci', async () => {
    process.env.DEMO_MODE = 'true'
    const { booking } = accepted(await createBooking(input({ warehouseCode: 'SDA', sjCode: demoSj('SDA'), plate: 'L 2 BB' }), ctx('s4')))
    expect(await setBookingStatus(booking.id, 's4', 'tidak_datang')).toMatchObject({ result: 'ok', row: { status: 'tidak_datang' } })
    expect(await setBookingStatus(booking.id, 's4', 'tiba')).toEqual({ result: 'conflict', current: 'tidak_datang' })
  })

  afterAll(async () => { await pool.end() })
})
