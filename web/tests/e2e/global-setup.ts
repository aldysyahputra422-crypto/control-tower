import path from 'node:path'
import { config } from 'dotenv'
import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'

/** Migrasi + seed DB uji (tanggal digeser ke hari ini WIB) sebelum e2e berjalan. */
export default async function globalSetup() {
  config({ path: '.env.local', quiet: true })
  const url = process.env.DATABASE_URL_TEST
  if (!url || !/control_tower_test/.test(url)) throw new Error('DATABASE_URL_TEST belum diset ke DB uji (web/.env.local)')
  const m = new Pool({ connectionString: url })
  await migrate(drizzle(m), { migrationsFolder: './drizzle' })
  await m.end()

  // client.ts membaca DATABASE_URL saat diimpor → set dulu, baru impor dinamis
  process.env.DATABASE_URL = url
  const { loadSeed } = await import('../../src/lib/db/seed')
  const { todayWIB } = await import('../../src/lib/domain/dates')
  const { pool } = await import('../../src/lib/db/client')
  await loadSeed(path.resolve(__dirname, '../../../pipeline/out/seed'), todayWIB())
  await pool.end()
}
