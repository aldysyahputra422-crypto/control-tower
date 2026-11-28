import { toChatId } from '@/lib/domain/phone'

export type WaResult = { status: 'terkirim' | 'gagal' | 'pratinjau'; error?: string }

const TIMEOUT_MS = 8000

/**
 * Kirim teks WhatsApp via OpenWA. Tidak pernah melempar error.
 * Env dibaca saat dipanggil. Tanpa OPENWA_URL/OPENWA_API_KEY/OPENWA_SESSION_ID → 'pratinjau'.
 * Pengaman keras: di demo publik (DEMO_MODE=true) selalu 'pratinjau', kecuali WA_LIVE_ALLOWED=1 eksplisit,
 * supaya env OpenWA yang terisi tidak sengaja membuat pengunjung mengirim WA sungguhan.
 */
export async function sendWa(phone62: string, text: string, fetchImpl: typeof fetch = fetch): Promise<WaResult> {
  if (process.env.DEMO_MODE === 'true' && process.env.WA_LIVE_ALLOWED !== '1') return { status: 'pratinjau' }
  const base = process.env.OPENWA_URL
  const key = process.env.OPENWA_API_KEY
  const session = process.env.OPENWA_SESSION_ID
  if (!base || !key || !session) return { status: 'pratinjau' }

  const url = `${base.replace(/\/+$/, '')}/api/sessions/${encodeURIComponent(session)}/messages/send-text`
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let timer: ReturnType<typeof setTimeout> | undefined
  // Balapan terhadap timeout agar fetch yang mengabaikan signal tetap selesai ≤ ~8 dtk.
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)
  })
  try {
    const res = await Promise.race([
      fetchImpl(url, {
        method: 'POST',
        headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: toChatId(phone62), text }),
        signal,
      }),
      timeout,
    ])
    if (!res.ok) return { status: 'gagal', error: `OpenWA HTTP ${res.status}` }
    return { status: 'terkirim' }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'unknown'
    const isTimeout = msg === 'timeout' || (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError'))
    return { status: 'gagal', error: isTimeout ? 'OpenWA timeout (8s)' : `OpenWA tidak terjangkau: ${msg}` }
  } finally {
    clearTimeout(timer)
  }
}
