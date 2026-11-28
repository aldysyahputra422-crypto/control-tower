// Reset demo harian. Sengaja memakai import relatif (bukan alias '@/') agar bisa dibundel
// oleh Netlify Functions tanpa konfigurasi path tambahan.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { pool } from '../db/client'
import { loadSeed } from '../db/seed'
import { photoStore } from '../storage/photos'

type Env = Record<string, string | undefined>

function dbName(url: string | undefined): string | null {
  if (!url) return null
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, '')) || null
  } catch {
    return null
  }
}

/**
 * Pengaman: reset/seed menghapus SEMUA data. Hanya jalan bila DEMO_MODE === 'true',
 * nama database berakhiran `_test`, atau ALLOW_SEED_RESET=1 (eksplisit).
 */
export function assertResetAllowed(env: Env = process.env): void {
  if (env.DEMO_MODE === 'true') return
  if (env.ALLOW_SEED_RESET === '1') return
  if (dbName(env.DATABASE_URL)?.endsWith('_test')) return
  throw new Error(
    'Reset/seed ditolak: set DEMO_MODE=true, atau ALLOW_SEED_RESET=1, atau gunakan database berakhiran _test. ' +
      'Operasi ini menghapus seluruh data.',
  )
}

/**
 * Cari folder seed CSV. Urutan: env SEED_DIR, `seed/` di deployment function (hasil prebuild),
 * `web/seed`, lalu `../pipeline/out/seed` (checkout lokal).
 */
export function resolveSeedDir(env: Env = process.env): string {
  const roots = [env.LAMBDA_TASK_ROOT, process.cwd()].filter((r): r is string => !!r)
  const candidates = [
    env.SEED_DIR,
    ...roots.flatMap((r) => [path.join(r, 'seed'), path.join(r, 'web', 'seed'), path.join(r, '..', 'pipeline', 'out', 'seed')]),
  ].filter((c): c is string => !!c)
  const hit = candidates.find((c) => fs.existsSync(path.join(c, 'meta.csv')))
  if (!hit) throw new Error(`Folder seed tidak ditemukan; dicoba: ${candidates.join(', ')}`)
  return hit
}

const fingerprints = new Map<string, string>()

/** Sidik jari isi seed (sha256 semua CSV, urut nama); di-cache per folder per instance. */
export function seedFingerprint(dir: string): string {
  const hit = fingerprints.get(dir)
  if (hit) return hit
  const h = crypto.createHash('sha256')
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.csv')).sort()) {
    h.update(f).update('\0').update(fs.readFileSync(path.join(dir, f)))
  }
  const fp = h.digest('hex').slice(0, 16)
  fingerprints.set(dir, fp)
  return fp
}

/** Muat ulang seed bergeser ke `today` (WIB) dan hapus semua foto unggahan pengunjung. */
export async function dailyReset(today: string, opts: { seedDir?: string } = {}): Promise<void> {
  assertResetAllowed()
  const dir = opts.seedDir ?? resolveSeedDir()
  await loadSeed(dir, today)
  // Cap versi seed (hex murni, aman diinline): ensureSeeded memuat ulang bila isi seed berubah.
  await pool.query(`COMMENT ON TABLE demand_daily IS 'seed:${seedFingerprint(dir)}'`)
  await photoStore.clear()
}
