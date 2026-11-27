import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'

// Bawa skema test DB ke versi migrasi terbaru sebelum db test berjalan.
export default async function setup() {
  const url = process.env.DATABASE_URL_TEST
  if (!url) throw new Error('DATABASE_URL_TEST belum diset (web/.env.local)')
  const pool = new Pool({ connectionString: url })
  await migrate(drizzle(pool), { migrationsFolder: './drizzle' })
  await pool.end()
}
