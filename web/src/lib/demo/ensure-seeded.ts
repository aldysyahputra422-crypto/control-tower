// Seed awal untuk database yang masih kosong (Netlify Database baru di-provision kosong), dan cadangan bila
// reset harian terjadwal terlewat (data masih bertanggal kemarin). Import relatif agar aman dibundel.
import type { PoolClient } from 'pg'
import { pool } from '../db/client'
import { todayWIB } from '../domain/dates'
import { dailyReset, resolveSeedDir, seedFingerprint } from './reset'

// Kunci advisory (sesi) khusus seeding awal; angka bebas, unik di aplikasi ini.
const SEED_LOCK = 0x5eed_c7

/**
 * "Hari ini" versi seed yang sedang dimuat: tanggal terakhir `demand_daily` (seed menulis permintaan harian
 * sampai tanggal anchor = hari seed; aplikasi tidak pernah menulis tabel ini). null bila kosong.
 * Uji unit menjaga asumsi ini (maks. tanggal demand_daily.csv == meta.anchor_date).
 */
export async function seededDay(client: Pick<PoolClient, 'query'>): Promise<string | null> {
  const r = await client.query(
    `select case when exists (select 1 from warehouses) then (select max(date) from demand_daily)::text end as day`,
  )
  return r.rows[0].day ?? null
}

/** Sidik jari seed yang tersimpan (COMMENT pada demand_daily), atau null bila belum ada. */
async function storedFingerprint(client: Pick<PoolClient, 'query'>): Promise<string | null> {
  const r = await client.query(`select obj_description('public.demand_daily'::regclass, 'pg_class') as c`)
  const c: string | null = r.rows[0]?.c ?? null
  return c?.startsWith('seed:') ? c.slice(5) : null
}

async function needsSeed(client: PoolClient, today: string, fingerprint: string): Promise<boolean> {
  if ((await seededDay(client)) !== today) return true
  return (await storedFingerprint(client)) !== fingerprint
}

/**
 * Bila database kosong, seed bertanggal selain `today` (reset terjadwal terlewat), ATAU isi seed berubah
 * (sidik jari beda dengan cap di database), jalankan
 * dailyReset(today) satu kali. Aman terhadap permintaan paralel/antar-instance: kunci advisory + cek ulang
 * di dalam kunci.
 * @returns true bila seeding dijalankan oleh pemanggil ini.
 */
export async function seedIfNeeded(
  today: string = todayWIB(),
  opts: { seedDir?: string } = {},
): Promise<boolean> {
  const client = await pool.connect()
  let destroy = false
  try {
    const fp = seedFingerprint(opts.seedDir ?? resolveSeedDir())
    if (!(await needsSeed(client, today, fp))) return false
    await client.query('select pg_advisory_lock($1)', [SEED_LOCK])
    try {
      if (!(await needsSeed(client, today, fp))) return false
      await dailyReset(today, opts)
      return true
    } finally {
      // Bila unlock gagal, koneksi masih memegang kunci sesi: hancurkan, jangan kembalikan ke pool.
      try {
        await client.query('select pg_advisory_unlock($1)', [SEED_LOCK])
      } catch (e) {
        destroy = true
        throw e
      }
    }
  } finally {
    client.release(destroy)
  }
}

let done: { day: string; p: Promise<void> } | null = null

/**
 * Dipanggil di awal halaman/route yang membaca DB. Hanya aktif bila DEMO_MODE=true (deploy demo).
 * Hasil di-cache per instance per tanggal WIB: begitu tanggal berganti, cek sekali lagi (dan muat ulang seed
 * bila reset terjadwal belum jalan). Gagal → dicoba lagi pada permintaan berikutnya.
 */
export function ensureSeeded(): Promise<void> {
  if (process.env.DEMO_MODE !== 'true') return Promise.resolve()
  const today = todayWIB()
  if (done?.day !== today) {
    const entry: { day: string; p: Promise<void> } = {
      day: today,
      p: seedIfNeeded(today).then(
        (seeded) => { if (seeded) console.log(`ensureSeeded: seed dimuat untuk ${today} (kosong atau basi)`) },
        (e) => { if (done === entry) done = null; throw e },
      ),
    }
    done = entry
  }
  return done.p
}

/** Hanya untuk test: lupakan cache per instance. */
export function resetEnsureSeededCache(): void {
  done = null
}
