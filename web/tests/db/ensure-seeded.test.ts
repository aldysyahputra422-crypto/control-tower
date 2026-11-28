import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { db, pool } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import { ensureSeeded, resetEnsureSeededCache, seedIfNeeded, seededDay } from '@/lib/demo/ensure-seeded'
import { addDays, todayWIB } from '@/lib/domain/dates'
import { parse } from 'csv-parse/sync'

const SEED = path.resolve(__dirname, '../../../pipeline/out/seed')
const saved = { PHOTO_DIR: process.env.PHOTO_DIR, PHOTO_STORE: process.env.PHOTO_STORE, DEMO_MODE: process.env.DEMO_MODE, SEED_DIR: process.env.SEED_DIR }
let dir: string

async function truncateAll() {
  const r = await pool.query(`select tablename from pg_tables where schemaname = 'public' and tablename not like '__drizzle%'`)
  await pool.query(`truncate ${r.rows.map((x) => `"${x.tablename}"`).join(', ')}`)
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ensure-seeded-'))
  process.env.PHOTO_DIR = path.join(dir, 'photos')
  delete process.env.PHOTO_STORE
  process.env.DEMO_MODE = 'true'
  process.env.SEED_DIR = SEED
  resetEnsureSeededCache()
  await truncateAll()
})
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  resetEnsureSeededCache()
})
afterAll(async () => { await pool.end() })

describe('seed awal database kosong / basi', () => {
  it('panggilan pertama men-seed (tanggal hari ini), panggilan kedua no-op', async () => {
    expect(process.env.DATABASE_URL).toMatch(/control_tower_test/)
    expect(await db.select().from(t.warehouses)).toHaveLength(0)

    expect(await seedIfNeeded('2026-11-28')).toBe(true)
    expect((await db.select().from(t.warehouses)).length).toBeGreaterThan(0)
    const before = (await pool.query('select count(*)::int n from bookings')).rows[0].n
    await pool.query(`insert into attempts (scope, day, count) values ('x', '2026-11-28', 1)`)

    expect(await seedIfNeeded('2026-11-28')).toBe(false)
    // tidak di-reset ulang: baris aplikasi tetap ada
    expect((await pool.query('select count(*)::int n from attempts')).rows[0].n).toBe(1)
    expect((await pool.query('select count(*)::int n from bookings')).rows[0].n).toBe(before)
  })

  it('panggilan paralel hanya men-seed sekali', async () => {
    const r = await Promise.all([seedIfNeeded('2026-11-28'), seedIfNeeded('2026-11-28'), seedIfNeeded('2026-11-28')])
    expect(r.filter(Boolean)).toHaveLength(1)
  })

  it('ensureSeeded: seed bertanggal hari ini (WIB) bila DEMO_MODE=true, di-cache per instance', async () => {
    await ensureSeeded()
    const today = todayWIB()
    const r = await pool.query(`select count(*)::int n from bookings where date = $1`, [today])
    expect(r.rows[0].n).toBeGreaterThan(0)
    await truncateAll()
    await ensureSeeded() // cache: tidak cek ulang
    expect(await db.select().from(t.warehouses)).toHaveLength(0)
  })

  it('asumsi seededDay: tanggal terakhir demand_daily.csv sama dengan meta.anchor_date', () => {
    const read = (f: string) => parse(fs.readFileSync(path.join(SEED, f)), { columns: true, bom: true }) as Record<string, string>[]
    const anchor = read('meta.csv')[0].anchor_date
    const maxDemand = read('demand_daily.csv').map((r) => r.date).sort().at(-1)
    expect(maxDemand).toBe(anchor)
  })

  it('seed basi (kemarin): panggilan pertama memuat ulang ke hari ini, kedua no-op', async () => {
    const today = todayWIB()
    const yesterday = addDays(today, -1)
    expect(await seedIfNeeded(yesterday)).toBe(true)
    expect(await seededDay(pool)).toBe(yesterday)
    await pool.query(`insert into attempts (scope, day, count) values ('x', $1, 1)`, [yesterday])

    await ensureSeeded()
    expect(await seededDay(pool)).toBe(today)
    // reset benar-benar terjadi: baris aplikasi hilang, booking seed bertanggal hari ini
    expect((await pool.query('select count(*)::int n from attempts')).rows[0].n).toBe(0)
    expect((await pool.query('select count(*)::int n from bookings where date = $1', [today])).rows[0].n).toBeGreaterThan(0)

    await pool.query(`insert into attempts (scope, day, count) values ('y', $1, 1)`, [today])
    resetEnsureSeededCache() // tanpa cache pun: seed sudah hari ini → no-op
    await ensureSeeded()
    expect(await seedIfNeeded(today)).toBe(false)
    expect((await pool.query('select count(*)::int n from attempts')).rows[0].n).toBe(1)
  })

  it('seed basi + panggilan paralel: hanya satu yang memuat ulang', async () => {
    const today = todayWIB()
    await seedIfNeeded(addDays(today, -1))
    const r = await Promise.all([seedIfNeeded(today), seedIfNeeded(today), seedIfNeeded(today)])
    expect(r.filter(Boolean)).toHaveLength(1)
    expect(await seededDay(pool)).toBe(today)
  })

  it('ensureSeeded paralel di instance yang sama memakai satu promise', async () => {
    await Promise.all([ensureSeeded(), ensureSeeded(), ensureSeeded()])
    expect(await seededDay(pool)).toBe(todayWIB())
  })

  it('sidik jari seed beda: memuat ulang sekali, lalu no-op', async () => {
    const today = todayWIB()
    expect(await seedIfNeeded(today)).toBe(true)
    expect((await pool.query(`select obj_description('public.demand_daily'::regclass, 'pg_class') c`)).rows[0].c).toMatch(/^seed:[0-9a-f]{16}$/)
    await pool.query(`comment on table demand_daily is 'seed:lama'`)
    await pool.query(`insert into attempts (scope, day, count) values ('x', $1, 1)`, [today])
    expect(await seedIfNeeded(today)).toBe(true)
    expect((await pool.query('select count(*)::int n from attempts')).rows[0].n).toBe(0)
    expect(await seedIfNeeded(today)).toBe(false)
  })

  it('sidik jari sama: no-op', async () => {
    const today = todayWIB()
    await seedIfNeeded(today)
    await pool.query(`insert into attempts (scope, day, count) values ('x', $1, 1)`, [today])
    expect(await seedIfNeeded(today)).toBe(false)
    expect((await pool.query('select count(*)::int n from attempts')).rows[0].n).toBe(1)
  })

  it('ensureSeeded no-op tanpa DEMO_MODE', async () => {
    delete process.env.DEMO_MODE
    await ensureSeeded()
    expect(await db.select().from(t.warehouses)).toHaveLength(0)
  })
})
