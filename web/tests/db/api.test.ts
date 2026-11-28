import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { loadSeed } from '@/lib/db/seed'
import * as t from '@/lib/db/schema'
import { POST as postBooking } from '@/app/api/bookings/route'
import { GET as getQuota } from '@/app/api/quota/route'
import { POST as postStatus } from '@/app/api/bookings/[id]/status/route'
import { POST as postResend } from '@/app/api/bookings/[id]/resend/route'
import { GET as getPhoto } from '@/app/api/photos/[key]/route'
import { GET as getDemoCodes } from '@/app/api/demo-codes/route'
import { GET as getGateLog } from '@/app/api/gate-log/route'

const SEED = path.resolve(__dirname, '../../../pipeline/out/seed')
const TODAY = '2026-11-27'
const S1 = '11111111-1111-4111-8111-111111111111'
const S2 = '22222222-2222-4222-8222-222222222222'
const photoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-photos-'))

const JPEG = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'truk.jpg', { type: 'image/jpeg' })
const demoSjs = new Map<string, string>()

type Over = Record<string, string | File | null>
function formReq(over: Over = {}, sid?: string) {
  const base: Over = {
    driverName: 'Budi Santoso', phone: '0812-3456-6789', warehouseCode: 'SDA', date: TODAY,
    plate: 'L 1234 XY', sjCode: demoSjs.get('SDA')!, photoTruck: JPEG(),
  }
  const fd = new FormData()
  for (const [k, v] of Object.entries({ ...base, ...over })) if (v !== null) fd.append(k, v)
  return new Request('http://x/api/bookings', {
    method: 'POST', body: fd, headers: sid ? { cookie: `ct_sid=${sid}` } : {},
  })
}
const cookie = (sid?: string): RequestInit => ({ headers: sid ? { cookie: `ct_sid=${sid}` } : {} })
const bookingRows = async () => (await db.select().from(t.bookings)).length
const attemptsTotal = async () =>
  Number((await db.select({ n: sql<number>`coalesce(sum(count),0)` }).from(t.attempts))[0].n)
const params = <T,>(p: T) => ({ params: Promise.resolve(p) })

describe('booking API', () => {
  const prev = { demo: process.env.DEMO_MODE, photo: process.env.PHOTO_DIR }
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-27T03:00:00Z'))
    expect(process.env.DATABASE_URL).toMatch(/control_tower_test/)
    delete process.env.DEMO_MODE
    delete process.env.OPENWA_URL; delete process.env.OPENWA_API_KEY; delete process.env.OPENWA_SESSION_ID
    delete process.env.WA_LIVE_ALLOWED
    process.env.PHOTO_DIR = photoDir
    await loadSeed(SEED, TODAY)
    demoSjs.clear()
    for (const r of await db.select().from(t.shipments).where(eq(t.shipments.demo, true))) demoSjs.set(r.warehouseCode, r.sjCode)
  })
  afterEach(() => {
    vi.useRealTimers(); vi.unstubAllGlobals()
    for (const [k, v] of [['DEMO_MODE', prev.demo], ['PHOTO_DIR', prev.photo]] as const) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v
    }
  })
  afterAll(() => fs.rmSync(photoDir, { recursive: true, force: true }))

  it('foto hilang → 400 "Foto truk wajib diunggah." tanpa booking/attempt', async () => {
    const b0 = await bookingRows(), a0 = await attemptsTotal()
    const res = await postBooking(formReq({ photoTruck: null }))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ result: 'invalid', message: 'Foto truk wajib diunggah.' })
    expect(await bookingRows()).toBe(b0)
    expect(await attemptsTotal()).toBe(a0)
  })

  it('foto bukan gambar → 400', async () => {
    const b0 = await bookingRows(), a0 = await attemptsTotal()
    const res = await postBooking(formReq({ photoTruck: new File(['x'], 'a.pdf', { type: 'application/pdf' }) }))
    expect(res.status).toBe(400)
    expect((await res.json()).message).toBe('File harus berupa foto (JPG, PNG, atau HEIC).')
    const res2 = await postBooking(formReq({ photoDoc: new File(['x'], 'a.txt', { type: 'text/plain' }) }))
    expect(res2.status).toBe(400)
    expect(await bookingRows()).toBe(b0)
    expect(await attemptsTotal()).toBe(a0)
  })

  it('foto > 5 MB → 400', async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' })
    const b0 = await bookingRows()
    const res = await postBooking(formReq({ photoTruck: big }))
    expect(res.status).toBe(400)
    expect((await res.json()).message).toBe('Ukuran foto maksimal 5 MB.')
    expect(await bookingRows()).toBe(b0)
  })

  it('field kosong → 400 field_required tanpa attempt', async () => {
    const a0 = await attemptsTotal()
    for (const f of ['driverName', 'plate', 'sjCode', 'warehouseCode', 'date', 'phone']) {
      const res = await postBooking(formReq({ [f]: '   ' }))
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ result: 'invalid', reason: 'field_required', field: f, message: 'Wajib diisi.' })
    }
    expect(await attemptsTotal()).toBe(a0)
  })

  it('accepted mengembalikan wa.text sesuai template + foto tersimpan, tanpa nomor mentah', async () => {
    const res = await postBooking(formReq({ photoDoc: JPEG() }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.result).toBe('accepted')
    expect(body.wa.status).toBe('pratinjau')
    expect(body.wa.text).toContain('Kode Gate Pass: GP-SDA-271126-2')
    expect(body.wa.text).toContain('Jam bongkar: 13.00–16.00')
    expect(body.wa.text).toContain('Gudang: ')
    expect(body.booking).toMatchObject({ gatePass: 'GP-SDA-271126-2', slot: 2, slotWindow: '13.00–16.00', date: TODAY, phoneMasked: '0812****6789' })
    expect(JSON.stringify(body)).not.toContain('6281234566789')
    const [row] = await db.select().from(t.bookings).where(eq(t.bookings.gatePass, 'GP-SDA-271126-2'))
    expect(row.waText).toBe(body.wa.text)
    expect(row.photoTruckKey).toMatch(/^p-[0-9a-f-]{36}-truck\.jpg$/)
    expect(row.photoDocKey).toMatch(/-doc\.jpg$/)
    expect(fs.existsSync(path.join(photoDir, row.photoTruckKey!))).toBe(true)
    expect(fs.existsSync(path.join(photoDir, row.photoDocKey!))).toBe(true)
  })

  it('OpenWA gagal tidak membatalkan booking', async () => {
    process.env.OPENWA_URL = 'http://wa.test'; process.env.OPENWA_API_KEY = 'k'; process.env.OPENWA_SESSION_ID = 's'
    const f = vi.fn(async () => new Response('boom', { status: 500 }))
    vi.stubGlobal('fetch', f)
    const res = await postBooking(formReq())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.result).toBe('accepted')
    expect(body.wa.status).toBe('gagal')
    expect(f).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String((f.mock.calls[0] as unknown[])[1] && ((f.mock.calls[0] as unknown[])[1] as RequestInit).body))).toMatchObject({ chatId: '6281234566789@c.us' })
    const [row] = await db.select().from(t.bookings).where(eq(t.bookings.gatePass, 'GP-SDA-271126-2'))
    expect(row).toMatchObject({ waStatus: 'gagal', waText: body.wa.text })
  })

  it('resubmit duplikat: WA tidak dikirim ulang, teks tersimpan dikembalikan, foto tidak ditulis ulang', async () => {
    process.env.DEMO_MODE = 'true'
    process.env.OPENWA_URL = 'http://wa.test'; process.env.OPENWA_API_KEY = 'k'; process.env.OPENWA_SESSION_ID = 's'
    process.env.WA_LIVE_ALLOWED = '1' // DEMO_MODE=true: kirim sungguhan hanya dengan izin eksplisit
    const f = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', f)
    const first = await (await postBooking(formReq({}, S1))).json()
    expect(first.wa.status).toBe('terkirim')
    const files = fs.readdirSync(photoDir).length
    const second = await (await postBooking(formReq({}, S1))).json()
    expect(second).toMatchObject({ result: 'accepted', duplicate: true, wa: { status: 'terkirim', text: first.wa.text } })
    expect(f).toHaveBeenCalledTimes(1)
    expect(fs.readdirSync(photoDir).length).toBe(files)
  })

  it('rejected_quota: WA dengan alternatif terformat, tanpa foto tersimpan', async () => {
    process.env.PUBLIC_PORTAL_URL = 'https://portal.test/checkin'
    const files = fs.readdirSync(photoDir).length
    const res = await postBooking(formReq({ warehouseCode: 'KJY', sjCode: demoSjs.get('KJY')! }))
    delete process.env.PUBLIC_PORTAL_URL
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.result).toBe('rejected_quota')
    expect(body.alternatives.length).toBeGreaterThanOrEqual(2)
    expect(body.alternatives[0]).toEqual(expect.objectContaining({ warehouseCode: 'KJY', warehouseName: expect.any(String), date: expect.any(String), slot: expect.any(Number), kind: 'utama' }))
    expect(body.wa.text).toContain('PENUH')
    expect(body.wa.text).toMatch(/1\. \w+, \d+ \w+ 2026, Gudang .+, jam \d\d\.\d\d–\d\d\.\d\d/)
    expect(body.wa.text).toContain('https://portal.test/checkin')
    expect(fs.readdirSync(photoDir).length).toBe(files)
  })

  it('invalid dari service → 400 tanpa foto; rate limited → 429', async () => {
    const res = await postBooking(formReq({ sjCode: 'SJ-NOPE' }))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ result: 'invalid', reason: 'sj_not_found' })
    process.env.DEMO_MODE = 'true'
    await db.insert(t.attempts).values({ scope: S2, day: TODAY, count: 20 })
    const rl = await postBooking(formReq({}, S2))
    expect(rl.status).toBe(429)
    expect(await rl.json()).toEqual({ result: 'rate_limited', message: 'Terlalu banyak percobaan hari ini. Coba lagi besok.' })
  })

  it('GET /api/gate-log: halaman berikutnya per tab, scope dari cookie, hanya kolom tampil, nomor disamarkan', async () => {
    process.env.DEMO_MODE = 'true'
    const mine = await (await postBooking(formReq({}, S1))).json()
    expect(mine.result).toBe('accepted')
    const get = (q: string, sid?: string) => getGateLog(new Request(`http://x/api/gate-log?${q}`, cookie(sid)))

    const first = await (await get('tab=past&offset=0&limit=10', S1)).json()
    expect(first.total).toBeGreaterThan(10)
    expect(first.rows).toHaveLength(10)
    const next = await (await get('tab=past&offset=10&limit=10', S1)).json()
    expect(next.total).toBe(first.total)
    expect(next.rows.length).toBeGreaterThan(0)
    // tidak tumpang tindih, urutan sama dengan dasbor (tanggal turun)
    const ids = new Set(first.rows.map((r: { id: string }) => r.id))
    expect(next.rows.some((r: { id: string }) => ids.has(r.id))).toBe(false)
    expect(first.rows.at(-1).date >= next.rows[0].date).toBe(true)
    for (const r of [...first.rows, ...next.rows]) {
      expect(Object.keys(r).sort()).toEqual(['date', 'driverName', 'editable', 'gatePass', 'id', 'phoneMasked', 'photoDocKey',
        'photoTruckKey', 'plate', 'slotWindow', 'status', 'waStatus', 'warehouseName'])
      expect(r.phoneMasked).toMatch(/^08\d{2}\*{4}\d{4}$/)
    }

    // booking sandbox S1 hanya terlihat oleh S1; filter gudang ikut
    const today1 = await (await get('tab=today&offset=0&limit=100&gudang=SDA', S1)).json()
    const today2 = await (await get('tab=today&offset=0&limit=100&gudang=SDA', S2)).json()
    expect(today1.rows.some((r: { plate: string; editable: boolean }) => r.plate === 'L 1234 XY' && r.editable)).toBe(true)
    expect(today2.rows.some((r: { plate: string }) => r.plate === 'L 1234 XY')).toBe(false)
    expect(today1.rows.every((r: { warehouseName: string }) => r.warehouseName === 'Sidoarjo')).toBe(true)

    for (const bad of ['tab=x', 'tab=past&offset=-1', 'tab=past&limit=0', 'tab=past&limit=101', 'offset=0']) {
      expect((await get(bad, S1)).status).toBe(400)
    }
  })

  it('GET /api/quota', async () => {
    const res = await getQuota(new Request('http://x/api/quota?warehouse=SDA&date=2026-11-27'))
    expect(await res.json()).toEqual({ used: 1, capacity: 2 })
    expect((await getQuota(new Request('http://x/api/quota?warehouse=SDA'))).status).toBe(400)
  })

  it('status booking: terjadwal → tiba → selesai; status tidak valid → 400', async () => {
    const body = await (await postBooking(formReq())).json()
    expect(body.result).toBe('accepted')
    const [row] = await db.select().from(t.bookings).where(eq(t.bookings.gatePass, 'GP-SDA-271126-2'))
    const post = (status: unknown, id = row.id) => postStatus(
      new Request('http://x', { method: 'POST', body: JSON.stringify({ status }) }), params({ id }))
    for (const s of ['tiba', 'selesai']) {
      const r = await post(s)
      expect(r.status).toBe(200)
      expect((await r.json()).status).toBe(s)
      expect((await db.select().from(t.bookings).where(eq(t.bookings.id, row.id)))[0].status).toBe(s)
    }
    expect((await post('ngawur')).status).toBe(400)
    expect((await post(undefined)).status).toBe(400)
    expect((await db.select().from(t.bookings).where(eq(t.bookings.id, row.id)))[0].status).toBe('selesai')
    const nf = await post('tiba', crypto.randomUUID())
    expect(nf.status).toBe(404)
    expect(await nf.json()).toEqual({ message: 'Booking tidak ditemukan.' })
  })

  it('status: transisi tidak sah atau ganda → 409 dengan pesan muat ulang', async () => {
    const body = await (await postBooking(formReq())).json()
    expect(body.result).toBe('accepted')
    const [row] = await db.select().from(t.bookings).where(eq(t.bookings.gatePass, 'GP-SDA-271126-2'))
    const post = (status: string) => postStatus(
      new Request('http://x', { method: 'POST', body: JSON.stringify({ status }) }), params({ id: row.id }))
    const skip = await post('selesai') // terjadwal → selesai dilarang
    expect(skip.status).toBe(409)
    expect(await skip.json()).toEqual({ message: 'Status sudah berubah, muat ulang halaman.' })
    expect((await post('tiba')).status).toBe(200)
    expect((await post('tiba')).status).toBe(409) // klik ganda
    expect((await post('tidak_datang')).status).toBe(409) // tiba → tidak datang dilarang
    expect((await db.select().from(t.bookings).where(eq(t.bookings.id, row.id)))[0].status).toBe('tiba')
  })

  it('status pada baris seed di mode demo → 404', async () => {
    process.env.DEMO_MODE = 'true'
    const [seedRow] = await db.select().from(t.bookings).where(eq(t.bookings.scope, 'shared')).limit(1)
    const r = await postStatus(new Request('http://x', { method: 'POST', body: JSON.stringify({ status: 'tiba' }), ...cookie(S1) }),
      params({ id: seedRow.id }))
    expect(r.status).toBe(404)
    expect((await db.select().from(t.bookings).where(eq(t.bookings.id, seedRow.id)))[0].status).toBe(seedRow.status)
  })

  it('resend: kirim ulang teks tersimpan, perbarui wa_status; scope lain → 404', async () => {
    process.env.DEMO_MODE = 'true'
    const body = await (await postBooking(formReq({}, S1))).json()
    const [row] = await db.select().from(t.bookings).where(eq(t.bookings.scope, S1))
    process.env.OPENWA_URL = 'http://wa.test'; process.env.OPENWA_API_KEY = 'k'; process.env.OPENWA_SESSION_ID = 's'
    process.env.WA_LIVE_ALLOWED = '1' // DEMO_MODE=true: kirim sungguhan hanya dengan izin eksplisit
    const f = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', f)
    const mk = (sid: string) => new Request('http://x', { method: 'POST', ...cookie(sid) })
    expect((await postResend(mk(S2), params({ id: row.id }))).status).toBe(404)
    expect(f).not.toHaveBeenCalled()
    const ok = await postResend(mk(S1), params({ id: row.id }))
    expect(ok.status).toBe(200)
    expect((await ok.json()).wa).toEqual({ status: 'terkirim', text: body.wa.text })
    expect(JSON.parse(((f.mock.calls[0] as unknown[])[1] as RequestInit).body as string).text).toBe(body.wa.text)
    expect((await db.select().from(t.bookings).where(eq(t.bookings.id, row.id)))[0].waStatus).toBe('terkirim')
    expect((await postResend(mk(S1), params({ id: 'bukan-uuid' }))).status).toBe(404)
  })

  it('foto GET: pemilik scope boleh, scope lain 404, kunci tak dikenal 404, header benar', async () => {
    process.env.DEMO_MODE = 'true'
    await postBooking(formReq({}, S1))
    const [row] = await db.select().from(t.bookings).where(eq(t.bookings.scope, S1))
    const key = row.photoTruckKey!
    const ok = await getPhoto(new Request('http://x', cookie(S1)), params({ key }))
    expect(ok.status).toBe(200)
    expect(ok.headers.get('Content-Type')).toBe('image/jpeg')
    expect(ok.headers.get('Cache-Control')).toBe('private, max-age=3600')
    expect(new Uint8Array(await ok.arrayBuffer())[0]).toBe(0xff)
    expect((await getPhoto(new Request('http://x', cookie(S2)), params({ key }))).status).toBe(404)
    expect((await getPhoto(new Request('http://x', cookie(S1)), params({ key: 'p-tidak-ada.jpg' }))).status).toBe(404)
    expect((await getPhoto(new Request('http://x', cookie(S1)), params({ key: '..%2Fx' }))).status).toBe(404)
  })

  it('demo-codes: [] di non-demo; 3 lalu 2 setelah satu dipakai; scope lain tetap 3', async () => {
    expect(await (await getDemoCodes(new Request('http://x'))).json()).toEqual([])
    process.env.DEMO_MODE = 'true'
    const codes = await (await getDemoCodes(new Request('http://x', cookie(S1)))).json()
    expect(codes).toHaveLength(3)
    expect(codes[0]).toEqual({ sjCode: expect.any(String), warehouseCode: expect.any(String), warehouseName: expect.any(String), date: expect.any(String) })
    const c = codes[0]
    await db.insert(t.bookings).values({
      scope: S1, warehouseCode: c.warehouseCode, date: TODAY, slot: 1, sjCode: c.sjCode, driverName: 'X',
      phone: '6281234566789', plate: 'B 1 A', gatePass: 'GP-TEST', status: 'terjadwal', waStatus: 'pratinjau',
    })
    const after = await (await getDemoCodes(new Request('http://x', cookie(S1)))).json()
    expect(after).toHaveLength(2)
    expect(after.map((x: { sjCode: string }) => x.sjCode)).not.toContain(c.sjCode)
    expect(await (await getDemoCodes(new Request('http://x', cookie(S2)))).json()).toHaveLength(3)
  })
})
