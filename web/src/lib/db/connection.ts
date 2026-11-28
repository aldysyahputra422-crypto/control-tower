// Pemilihan connection string. Sengaja tanpa alias '@/' agar ikut terbundel di Netlify Functions.
import { getConnectionString } from '@netlify/database'

type Env = Record<string, string | undefined>

const SSL_AS_VERIFY_FULL = new Set(['prefer', 'require', 'verify-ca'])

/** Sama seperti @netlify/database: sslmode prefer/require/verify-ca dibuat eksplisit verify-full. */
function explicitSslMode(url: string): string {
  try {
    const u = new URL(url)
    const mode = u.searchParams.getAll('sslmode').at(-1)
    if (!mode || !SSL_AS_VERIFY_FULL.has(mode)) return url
    u.searchParams.set('sslmode', 'verify-full')
    return u.toString()
  } catch {
    return url
  }
}

/**
 * Lokal & test: DATABASE_URL (tidak berubah). Di Netlify: koneksi Netlify Database
 * (NETLIFY_DB_URL lewat getConnectionString()). Tidak ada keduanya: undefined
 * (pg lalu memakai default PG* env, dan query gagal dengan pesan koneksi biasa).
 * Di Netlify (NETLIFY=true / NETLIFY_DB_URL) kegagalan getConnectionString() dilempar ulang dengan pesan jelas.
 */
export function selectConnectionString(
  env: Env = process.env,
  netlify: () => string = getConnectionString,
): string | undefined {
  if (env.DATABASE_URL) return env.DATABASE_URL
  try {
    return explicitSslMode(netlify())
  } catch (e) {
    // Di Netlify, konfigurasi DB yang hilang/salah harus gagal jelas (bukan ECONNREFUSED ke localhost).
    if (env.NETLIFY === 'true' || env.NETLIFY_DB_URL) {
      const reason = e instanceof Error ? e.message : String(e)
      throw new Error(`Netlify Database tidak dapat dikonfigurasi (cek env NETLIFY_DB_URL): ${reason}`)
    }
    return undefined
  }
}
