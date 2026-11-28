// Seed awal untuk database yang masih kosong (Netlify Database baru di-provision kosong).
// Import relatif agar aman dibundel.
import type { PoolClient } from 'pg'
import { pool } from '../db/client'
import { todayWIB } from '../domain/dates'
import { dailyReset } from './reset'

// Kunci advisory (sesi) khusus seeding awal; angka bebas, unik di aplikasi ini.
const SEED_LOCK = 0x5eed_c7

async function isEmpty(client: PoolClient): Promise<boolean> {
  const r = await client.query('select not exists (select 1 from warehouses) as empty')
  return r.rows[0].empty === true
}

/**
 * Bila tabel `warehouses` kosong, jalankan dailyReset(today) satu kali. Aman terhadap
 * permintaan paralel/antar-instance: kunci advisory + cek ulang di dalam kunci.
 * @returns true bila seeding dijalankan oleh pemanggil ini.
 */
export async function seedIfEmpty(
  today: string = todayWIB(),
  opts: { seedDir?: string } = {},
): Promise<boolean> {
  const client = await pool.connect()
  let destroy = false
  try {
    if (!(await isEmpty(client))) return false
    await client.query('select pg_advisory_lock($1)', [SEED_LOCK])
    try {
      if (!(await isEmpty(client))) return false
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

let done: Promise<void> | null = null

/**
 * Dipanggil di awal halaman/route yang membaca DB. Hanya aktif bila DEMO_MODE=true
 * (deploy demo); hasil di-cache per instance, gagal -> dicoba lagi pada permintaan berikutnya.
 */
export function ensureSeeded(): Promise<void> {
  if (process.env.DEMO_MODE !== 'true') return Promise.resolve()
  done ??= seedIfEmpty().then(
    (seeded) => { if (seeded) console.log('ensureSeeded: database kosong, seed awal dimuat') },
    (e) => { done = null; throw e },
  )
  return done
}

/** Hanya untuk test: lupakan cache per instance. */
export function resetEnsureSeededCache(): void {
  done = null
}
