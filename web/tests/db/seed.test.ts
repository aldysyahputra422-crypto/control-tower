import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parse } from 'csv-parse/sync'
import { and, eq, sql } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { db, pool } from '@/lib/db/client'
import { loadSeed } from '@/lib/db/seed'
import * as t from '@/lib/db/schema'

const SEED = path.resolve(__dirname, '../../../pipeline/out/seed')
const csvRowCount = (f: string) =>
  parse(fs.readFileSync(path.join(SEED, f)), { columns: true, skip_empty_lines: true }).length
const count = async (table: PgTable) =>
  Number((await db.select({ n: sql<number>`count(*)` }).from(table))[0].n)

describe('loadSeed', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL).toMatch(/control_tower_test/)
    await loadSeed(SEED, '2026-12-05')
  })

  it('menggeser tanggal seed ke hari ini', async () => {
    const r = await db.select().from(t.bookings).where(eq(t.bookings.date, '2026-12-05'))
    expect(r.filter((b) => b.warehouseCode === 'KJY')).toHaveLength(2)
  })

  it('jumlah baris sama dengan CSV', async () => {
    const pairs: [PgTable, string][] = [
      [t.warehouses, 'warehouses.csv'], [t.factories, 'factories.csv'],
      [t.distances, 'distances.csv'], [t.routes, 'routes.csv'], [t.skus, 'skus.csv'],
      [t.batches, 'batches.csv'], [t.demandDaily, 'demand_daily.csv'],
      [t.temperatureReadings, 'temperature_readings.csv'], [t.cycleCounts, 'cycle_counts.csv'],
      [t.receipts, 'receipts.csv'], [t.shipments, 'shipments.csv'],
      [t.bookings, 'bookings.csv'], [t.rejections, 'rejections.csv'],
    ]
    for (const [table, file] of pairs) expect(await count(table), file).toBe(csvRowCount(file))
  })

  it('menghitung ulang gate_pass dari tanggal yang sudah digeser', async () => {
    const rows = await db.select().from(t.bookings)
    for (const b of rows) {
      const [y, m, d] = b.date.split('-')
      expect(b.gatePass).toBe(`GP-${b.warehouseCode}-${d}${m}${y.slice(2)}-${b.slot}`)
    }
    const kjy = await db.select().from(t.bookings)
      .where(and(eq(t.bookings.date, '2026-12-05'), eq(t.bookings.warehouseCode, 'KJY'), eq(t.bookings.slot, 1)))
    expect(kjy[0].gatePass).toBe('GP-KJY-051226-1')
    expect(kjy[0].scope).toBe('shared')
    expect(kjy[0].waText).toBeNull()
  })

  it('menggeser timestamp utuh sebesar 8 hari', async () => {
    const r = await db.execute(sql`select min(ts) as mn, max(ts) as mx from temperature_readings`)
    const { mn, mx } = r.rows[0] as { mn: string | Date; mx: string | Date }
    // seed: 2026-10-29T00:00+07 .. 2026-11-27T23:50+07  -> +8 hari
    expect(new Date(mn).toISOString()).toBe('2026-11-05T17:00:00.000Z')
    expect(new Date(mx).toISOString()).toBe('2026-12-05T16:50:00.000Z')
  })

  it('menggeser kolom date lain dan mengosongkan tabel aplikasi saat dimuat ulang', async () => {
    const [m] = await db.select({ mx: sql<string>`max(date)::text` }).from(t.demandDaily)
    expect(m.mx).toBe('2026-12-05')
    await db.insert(t.attempts).values({ scope: 's1', day: '2026-12-05', count: 1 })
    await loadSeed(SEED, '2026-12-05')
    expect(await count(t.attempts)).toBe(0)
  })

  it('batas aplikasi: slot hanya 1 atau 2 dan unik per scope', async () => {
    await expect(db.insert(t.bookings).values({
      warehouseCode: 'KJY', date: '2026-12-06', slot: 3, sjCode: 'X', driverName: 'a', phone: '08', plate: 'L 1 A',
      gatePass: 'g', status: 'terjadwal', waStatus: 'pratinjau',
    })).rejects.toThrow()
  })

  afterAll(async () => { await pool.end() })
})
