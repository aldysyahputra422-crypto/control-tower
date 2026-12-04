import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import path from 'node:path'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { loadSeed } from '@/lib/db/seed'
import * as t from '@/lib/db/schema'
import { GET, POST } from '@/app/api/advice-actions/route'
import { adviceKey, type Advice } from '@/lib/domain/advisor'
import { ADVICE_DAILY_ACTION_LIMIT } from '@/lib/domain/constants'
import { executorsFor } from '@/lib/domain/executors'
import { getTowerData } from '@/lib/queries/tower'

const SEED = path.resolve(__dirname, '../../../pipeline/out/seed')
const TODAY = '2026-11-27'
const S1 = '33333333-3333-4333-8333-333333333333'
const S2 = '44444444-4444-4444-8444-444444444444'

const get = (sid: string) => GET(new Request('http://x/api/advice-actions', { headers: { cookie: `ct_sid=${sid}` } }))
const post = (sid: string, body: unknown) => POST(new Request('http://x/api/advice-actions', {
  method: 'POST', headers: { cookie: `ct_sid=${sid}`, 'content-type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
}))

describe('advice-actions API', () => {
  const prevDemo = process.env.DEMO_MODE
  let advice: Advice[] = []
  let a: Advice
  let key: string
  let actor: string

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-27T03:00:00Z'))
    await loadSeed(SEED, TODAY)
    advice = (await getTowerData({ scope: S1, warehouse: 'ALL', rangeDays: 30, today: TODAY })).advice
    vi.useRealTimers()
    a = advice.find((x) => x.kind === 'mutasi') ?? advice[0]
    key = adviceKey(a)
    actor = executorsFor(a)[0].id
  })
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-27T03:00:00Z'))
    process.env.DEMO_MODE = 'true'
    await db.delete(t.adviceActions)
    await db.delete(t.attempts)
  })
  afterEach(() => {
    vi.useRealTimers()
    if (prevDemo === undefined) delete process.env.DEMO_MODE; else process.env.DEMO_MODE = prevDemo
  })

  it('seed punya saran untuk diuji, kuncinya unik', () => {
    expect(advice.length).toBeGreaterThan(1)
    expect(new Set(advice.map(adviceKey)).size).toBe(advice.length)
  })

  it('dikerjakan → selesai tercatat per sesi; sesi lain kosong', async () => {
    expect((await (await get(S1)).json()).actions).toEqual([])
    const r1 = await post(S1, { adviceKey: key, status: 'dikerjakan', actor })
    expect(r1.status).toBe(200)
    const b1 = await r1.json()
    expect(b1.action).toMatchObject({ adviceKey: key, status: 'dikerjakan', actor })
    expect(b1.action.actorLabel).toMatch(/^\p{L}+, /u)

    const r2 = await post(S1, { adviceKey: key, status: 'selesai', actor })
    expect(r2.status).toBe(200)
    const log = (await (await get(S1)).json()).actions
    expect(log.map((x: { status: string }) => x.status)).toEqual(['dikerjakan', 'selesai'])
    expect((await (await get(S2)).json()).actions).toEqual([])
    const rows = await db.select().from(t.adviceActions).where(eq(t.adviceActions.scope, S1))
    expect(rows).toHaveLength(2)
  })

  it('tanpa lompat dan tanpa ganda → 409', async () => {
    const skip = await post(S1, { adviceKey: key, status: 'selesai', actor })
    expect(skip.status).toBe(409)
    expect((await skip.json()).message).toBe('Tandai dikerjakan dulu sebelum selesai.')
    expect((await post(S1, { adviceKey: key, status: 'dikerjakan', actor })).status).toBe(200)
    const dup = await post(S1, { adviceKey: key, status: 'dikerjakan', actor })
    expect(dup.status).toBe(409)
    expect(await dup.json()).toMatchObject({ result: 'conflict', current: 'dikerjakan' })
    expect((await post(S1, { adviceKey: key, status: 'selesai', actor })).status).toBe(200)
    const again = await post(S1, { adviceKey: key, status: 'selesai', actor })
    expect(again.status).toBe(409)
    expect((await again.json()).current).toBe('selesai')
    // sesi lain mulai dari awal untuk saran yang sama
    expect((await post(S2, { adviceKey: key, status: 'dikerjakan', actor })).status).toBe(200)
  })

  it('selesai hanya oleh pelaksana yang mencatat dikerjakan → 400 bila beda', async () => {
    const other = executorsFor(a).find((e) => e.id !== actor)!.id
    expect((await post(S1, { adviceKey: key, status: 'dikerjakan', actor })).status).toBe(200)
    const wrong = await post(S1, { adviceKey: key, status: 'selesai', actor: other })
    expect(wrong.status).toBe(400)
    expect((await wrong.json()).reason).toBe('actor_mismatch')
    expect((await (await get(S1)).json()).actions.map((x: { status: string }) => x.status)).toEqual(['dikerjakan'])
    expect((await post(S1, { adviceKey: key, status: 'selesai', actor })).status).toBe(200)
  })

  it('klik ganda serentak hanya tercatat sekali', async () => {
    const rs = await Promise.all([1, 2, 3].map(() => post(S1, { adviceKey: key, status: 'dikerjakan', actor })))
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409, 409])
    expect(await db.select().from(t.adviceActions)).toHaveLength(1)
  })

  it('validasi: kunci tak dikenal, pelaksana di luar daftar, status, body', async () => {
    const unknown = await post(S1, { adviceKey: 'mutasi:B-9999:SDA>SBY', status: 'dikerjakan', actor })
    expect(unknown.status).toBe(404)
    expect((await unknown.json()).reason).toBe('advice_unknown')

    const outsider = ['KJY', 'SDA', 'MJK', 'SBY'].flatMap((w) => executorsFor({ kind: a.kind, warehouseCode: w }))
      .find((e) => !executorsFor(a).some((x) => x.id === e.id))!
    const wrongActor = await post(S1, { adviceKey: key, status: 'dikerjakan', actor: outsider.id })
    expect(wrongActor.status).toBe(400)
    expect((await wrongActor.json()).reason).toBe('actor_invalid')

    expect((await post(S1, { adviceKey: key, status: 'batal', actor })).status).toBe(400)
    expect((await post(S1, { adviceKey: key, status: 'dikerjakan' })).status).toBe(400)
    expect((await post(S1, '{bukan json')).status).toBe(400)
    expect(await db.select().from(t.adviceActions)).toHaveLength(0)
  })

  it('filter halaman ikut: saran gudang lain tidak berlaku di tampilan satu gudang', async () => {
    const other = (['KJY', 'SDA', 'MJK', 'SBY'] as const).find((w) => w !== a.warehouseCode)!
    const r = await post(S1, { adviceKey: key, status: 'dikerjakan', actor, gudang: other, rentang: '30' })
    expect(r.status).toBe(404)
    const own = await post(S1, { adviceKey: key, status: 'dikerjakan', actor, gudang: a.warehouseCode, rentang: '30' })
    expect(own.status).toBe(200)
  })

  it(`batas laju: lebih dari ${ADVICE_DAILY_ACTION_LIMIT} catatan per sesi per hari → 429 (hanya mode demo)`, async () => {
    await db.insert(t.attempts).values({ scope: `advice:${S1}`, day: TODAY, count: ADVICE_DAILY_ACTION_LIMIT })
    const r = await post(S1, { adviceKey: key, status: 'dikerjakan', actor })
    expect(r.status).toBe(429)
    expect((await r.json()).message).toMatch(/Coba lagi besok/)
    // kuota booking sesi yang sama tidak tersentuh
    expect(await db.select().from(t.attempts).where(eq(t.attempts.scope, S1))).toHaveLength(0)
    // sesi lain tidak ikut terkena
    expect((await post(S2, { adviceKey: key, status: 'dikerjakan', actor })).status).toBe(200)
  })
})
