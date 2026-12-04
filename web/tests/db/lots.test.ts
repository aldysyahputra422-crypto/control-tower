import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import path from 'node:path'
import { db } from '@/lib/db/client'
import { loadSeed } from '@/lib/db/seed'
import * as t from '@/lib/db/schema'
import { GET as search } from '@/app/api/lots/route'
import { DELETE, GET as holds, POST } from '@/app/api/lot-holds/route'
import { LOT_DAILY_HOLD_LIMIT } from '@/lib/domain/constants'

const SEED = path.resolve(__dirname, '../../../pipeline/out/seed')
const TODAY = '2026-11-27'
const S1 = '55555555-5555-4555-8555-555555555555'
const S2 = '66666666-6666-4666-8666-666666666666'
const LOT = 'GRS-YGS-001'

const cookie = (sid: string) => ({ cookie: `ct_sid=${sid}` })
const find = (sid: string, q: string) => search(new Request(`http://x/api/lots?q=${encodeURIComponent(q)}`, { headers: cookie(sid) }))
const send = (method: 'POST' | 'DELETE', sid: string, body: unknown) => (method === 'POST' ? POST : DELETE)(new Request('http://x/api/lot-holds', {
  method, headers: { ...cookie(sid), 'content-type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
}))

describe('lacak & tahan lot', () => {
  const prevDemo = process.env.DEMO_MODE
  beforeAll(async () => {
    await loadSeed(SEED, TODAY)
  })
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-27T03:00:00Z'))
    process.env.DEMO_MODE = 'true'
    await db.delete(t.lotHolds)
    await db.delete(t.attempts)
  })
  afterEach(() => {
    vi.useRealTimers()
    if (prevDemo === undefined) delete process.env.DEMO_MODE; else process.env.DEMO_MODE = prevDemo
  })

  it('nomor batch B-0078 → lot di 3 gudang, total karton & nilai, pabrik & tanggal produksi', async () => {
    const r = await find(S1, 'b78')
    expect(r.status).toBe(200)
    const body = await r.json()
    expect(body.kind).toBe('lot')
    const lot = body.lot
    expect(lot.lotCode).toBe(LOT)
    expect(lot.factory.name).toBe('Pabrik Gresik')
    expect(lot.productionDate).toBe('2026-10-16')
    expect(lot.sku.name).toBe('Yoghurt Stroberi 200 ml')
    expect(lot.batches.map((b: { id: string }) => b.id)).toEqual(['B-0078', 'B-0241', 'B-0240'])
    expect(new Set(lot.batches.map((b: { warehouseCode: string }) => b.warehouseCode))).toEqual(new Set(['SDA', 'KJY', 'MJK']))
    expect(lot.totalCartons).toBe(129)
    expect(lot.totalValueRp).toBe(129 * 124_000)
    expect(lot.hold).toBeNull()
    for (const b of lot.batches) {
      expect(b.inbound).toBeNull() // diterima > 30 hari lalu
      expect(lot.productionDate <= b.receivedDate).toBe(true)
      expect(['normal', 'menyimpang']).toContain(b.temp.status)
      expect(b.temp.partial).toBe(true)
    }
    expect(lot.others.lots).toBeGreaterThan(3)
    expect(lot.executors[0].label).toBe('Andi, Supervisor QA Gudang Sidoarjo')
    expect(lot.executors.at(-1).label).toBe('Hendra, Kepala Gudang Sidoarjo')
    expect(typeof body.ms).toBe('number')
  })

  it('kode lot langsung; batch dengan surat jalan membawa rute & jam tiba', async () => {
    const body = await (await find(S1, 'pdn-ygd-003')).json()
    expect(body.kind).toBe('lot')
    const withSj = body.lot.batches.filter((b: { inbound: unknown }) => b.inbound)
    expect(withSj.length).toBeGreaterThan(0)
    expect(withSj[0].inbound.route).toMatch(/^Pabrik Pandaan → /)
    expect(withSj[0].inbound.hours).toBeGreaterThan(0)
  })

  it('nama SKU → daftar lot, paling dekat kedaluwarsa dulu, maks 8', async () => {
    const body = await (await find(S1, 'yoghurt stroberi')).json()
    expect(body.kind).toBe('list')
    expect(body.lots.length).toBeLessThanOrEqual(8)
    expect(body.total).toBeGreaterThan(1)
    expect(body.lots[0].lotCode).toBe(LOT)
    const exp = body.lots.map((l: { expiry: string }) => l.expiry)
    expect([...exp].sort()).toEqual(exp)
    expect((await (await find(S1, 'tidak ada barang ini')).json()).kind).toBe('none')
  })

  it('kode lot tanpa tanggal; tanggal produksi = kedaluwarsa − umur simpan (ikut tanggal yang digeser)', async () => {
    await loadSeed(SEED, '2026-12-04') // seed digeser 7 hari
    const lot = (await (await find(S1, 'B-0078')).json()).lot
    expect(lot.lotCode).toBe(LOT)
    expect(lot.expiry).toBe('2026-12-07')
    expect(lot.productionDate).toBe('2026-10-23') // 45 hari umur simpan yoghurt
    expect(lot.batches[0].receivedDate).toBe('2026-10-23')
    await loadSeed(SEED, TODAY)
  })

  it('validasi pencarian', async () => {
    expect((await find(S1, '  ')).status).toBe(400)
    expect((await find(S1, 'x'.repeat(61))).status).toBe(400)
  })

  it('tahan → terlihat di sesi ini saja → lepas', async () => {
    const r = await send('POST', S1, { lotCode: LOT, actor: 'SDA-qa' })
    expect(r.status).toBe(200)
    expect((await r.json()).hold).toMatchObject({ lotCode: LOT, actor: 'SDA-qa', actorLabel: 'Andi, Supervisor QA Gudang Sidoarjo' })
    expect((await send('POST', S1, { lotCode: LOT, actor: 'SDA-qa' })).status).toBe(409)
    expect((await (await find(S1, 'B-0240')).json()).lot.hold.actor).toBe('SDA-qa')
    expect((await (await find(S2, 'B-0240')).json()).lot.hold).toBeNull()
    expect((await (await holds(new Request('http://x', { headers: cookie(S2) }))).json()).holds).toEqual([])
    // lot lain SKU sama tetap boleh keluar; lot yang ditahan tidak terhitung di lot lain
    const other = await (await find(S1, 'GRS-YGS-004')).json()
    expect(other.lot.hold).toBeNull()
    const free = await (await find(S2, 'GRS-YGS-004')).json()
    expect(other.lot.others.lots).toBe(free.lot.others.lots - 1)

    expect((await send('DELETE', S2, { lotCode: LOT })).status).toBe(409)
    expect((await send('DELETE', S1, { lotCode: LOT })).status).toBe(200)
    expect((await (await find(S1, LOT)).json()).lot.hold).toBeNull()
  })

  it('validasi tahan: lot, pelaksana, body', async () => {
    expect((await send('POST', S1, 'bukan json')).status).toBe(400)
    expect((await send('POST', S1, { lotCode: 'XX', actor: 'SDA-qa' })).status).toBe(400)
    expect((await send('POST', S1, { lotCode: LOT })).status).toBe(400)
    expect((await send('POST', S1, { lotCode: 'GRS-YGS-999', actor: 'SDA-qa' })).status).toBe(404)
    // SBY tidak menyimpan lot ini; admin bukan penahan lot
    expect((await send('POST', S1, { lotCode: LOT, actor: 'SBY-qa' })).status).toBe(400)
    expect((await send('POST', S1, { lotCode: LOT, actor: 'SDA-admin' })).status).toBe(400)
    expect((await send('POST', S1, { lotCode: LOT, actor: 'MJK-qa' })).status).toBe(200)
  })

  it(`batas ${LOT_DAILY_HOLD_LIMIT} perubahan per sesi per hari di mode demo`, async () => {
    for (let i = 0; i < LOT_DAILY_HOLD_LIMIT / 2; i++) {
      expect((await send('POST', S1, { lotCode: LOT, actor: 'SDA-qa' })).status).toBe(200)
      expect((await send('DELETE', S1, { lotCode: LOT })).status).toBe(200)
    }
    expect((await send('POST', S1, { lotCode: LOT, actor: 'SDA-qa' })).status).toBe(429)
    expect((await send('POST', S2, { lotCode: LOT, actor: 'SDA-qa' })).status).toBe(200)
  })
})
