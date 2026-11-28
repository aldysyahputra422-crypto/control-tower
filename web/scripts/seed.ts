import { config } from 'dotenv'
config({ path: '.env.local', quiet: true })

async function main() {
  const { assertResetAllowed } = await import('../src/lib/demo/reset')
  assertResetAllowed()
  const { loadSeed } = await import('../src/lib/db/seed')
  const { pool } = await import('../src/lib/db/client')
  const { todayWIB } = await import('../src/lib/domain/dates')
  const dir = process.env.SEED_DIR ?? '../pipeline/out/seed'
  const today = todayWIB()
  const t0 = Date.now()
  await loadSeed(dir, today)
  console.log(`seed dimuat untuk ${today} dalam ${Date.now() - t0} ms`)
  await pool.end()
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
