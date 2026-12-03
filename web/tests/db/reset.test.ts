import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { and, eq } from 'drizzle-orm'
import { db, pool } from '@/lib/db/client'
import { loadSeed } from '@/lib/db/seed'
import * as t from '@/lib/db/schema'
import { createBooking } from '@/lib/booking/service'
import { assertResetAllowed, dailyReset } from '@/lib/demo/reset'
import { photoStore } from '@/lib/storage/photos'

const SEED = path.resolve(__dirname, '../../../pipeline/out/seed')
const saved = {
  PHOTO_DIR: process.env.PHOTO_DIR, PHOTO_STORE: process.env.PHOTO_STORE,
  DEMO_MODE: process.env.DEMO_MODE, ALLOW_SEED_RESET: process.env.ALLOW_SEED_RESET,
}
let dir: string

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reset-'))
  process.env.PHOTO_DIR = path.join(dir, 'photos')
  delete process.env.PHOTO_STORE
  delete process.env.DEMO_MODE
  delete process.env.ALLOW_SEED_RESET
})
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})
afterAll(async () => { await pool.end() })

describe('dailyReset', () => {
  it('menghapus booking sandbox, memulihkan skenario demo, dan mengosongkan foto', async () => {
    expect(process.env.DATABASE_URL).toMatch(/control_tower_test/)
    process.env.DEMO_MODE = 'true' // scope sandbox aktif; sekaligus izin reset
    await loadSeed(SEED, '2026-11-27')
    const [sj] = await db.select().from(t.shipments)
      .where(and(eq(t.shipments.demo, true), eq(t.shipments.warehouseCode, 'SDA')))
    const r = await createBooking(
      { driverName: 'Budi Santoso', phone: '0812-3456-6789', warehouseCode: 'SDA', date: '2026-11-27',
        plate: 'L 1234 XY', sjCode: sj.sjCode, photoTruckKey: 'truck.jpg' },
      { scope: 's1', today: '2026-11-27' })
    expect(r.result).toBe('accepted')
    await photoStore.put('truck.jpg', new Uint8Array([1, 2, 3]), 'image/jpeg')
    await db.insert(t.adviceActions).values({ scope: 's1', adviceKey: 'mutasi:B-0078:SDA>SBY', status: 'dikerjakan', actor: 'Rina' })
    await db.insert(t.lotHolds).values({ scope: 's1', lotCode: 'GRS-261016-YGS', actor: 'Rina' })
    expect((await db.select().from(t.bookings).where(eq(t.bookings.scope, 's1'))).length).toBe(1)

    await dailyReset('2026-11-28', { seedDir: SEED })

    expect(await db.select().from(t.bookings).where(eq(t.bookings.scope, 's1'))).toHaveLength(0)
    expect(await db.select().from(t.adviceActions).where(eq(t.adviceActions.scope, 's1'))).toHaveLength(0)
    expect(await db.select().from(t.lotHolds).where(eq(t.lotHolds.scope, 's1'))).toHaveLength(0)
    const kjy = await db.select().from(t.bookings)
      .where(and(eq(t.bookings.date, '2026-11-28'), eq(t.bookings.warehouseCode, 'KJY')))
    expect(kjy).toHaveLength(2)
    expect(await photoStore.get('truck.jpg')).toBeNull()
  })

  it('menolak berjalan tanpa DEMO_MODE / DB _test / ALLOW_SEED_RESET', async () => {
    const prev = process.env.DATABASE_URL
    process.env.DATABASE_URL = 'postgres://u@h/control_tower'
    try {
      await expect(dailyReset('2026-11-28', { seedDir: SEED })).rejects.toThrow(/DEMO_MODE/)
    } finally { process.env.DATABASE_URL = prev }
  })
})

describe('assertResetAllowed', () => {
  const url = 'postgres://u:p@h:5432/control_tower?sslmode=require'
  it('menolak bila tidak ada izin', () => {
    expect(() => assertResetAllowed({ DATABASE_URL: url })).toThrow(/DEMO_MODE/)
    expect(() => assertResetAllowed({ DATABASE_URL: url, DEMO_MODE: 'false' })).toThrow()
    expect(() => assertResetAllowed({})).toThrow()
  })
  it('mengizinkan DEMO_MODE=true, nama DB berakhiran _test, atau ALLOW_SEED_RESET=1', () => {
    expect(() => assertResetAllowed({ DATABASE_URL: url, DEMO_MODE: 'true' })).not.toThrow()
    expect(() => assertResetAllowed({ DATABASE_URL: 'postgres://u@h/control_tower_test?x=1' })).not.toThrow()
    expect(() => assertResetAllowed({ DATABASE_URL: url, ALLOW_SEED_RESET: '1' })).not.toThrow()
  })
})
