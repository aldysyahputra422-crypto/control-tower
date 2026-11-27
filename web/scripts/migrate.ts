import { config } from 'dotenv'
config({ path: '.env.local', quiet: true })

async function main() {
  const { migrate } = await import('drizzle-orm/node-postgres/migrator')
  const { db, pool } = await import('../src/lib/db/client')
  await migrate(db, { migrationsFolder: './drizzle' })
  await pool.end()
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
