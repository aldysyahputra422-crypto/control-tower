import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { sendWa } from '@/lib/wa/openwa'

const KEYS = ['OPENWA_URL', 'OPENWA_API_KEY', 'OPENWA_SESSION_ID', 'DEMO_MODE', 'WA_LIVE_ALLOWED'] as const
const saved: Record<string, string | undefined> = {}

beforeEach(() => {
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k] }
})
afterEach(() => {
  for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] }
})

function setEnv() {
  process.env.OPENWA_URL = 'http://localhost:2785/'
  process.env.OPENWA_API_KEY = 'secret-key'
  process.env.OPENWA_SESSION_ID = 'sess1'
}

describe('sendWa', () => {
  test('tanpa env → pratinjau, fetch tidak dipanggil', async () => {
    const f = vi.fn()
    expect(await sendWa('6281234566789', 'x', f as unknown as typeof fetch)).toEqual({ status: 'pratinjau' })
    expect(f).not.toHaveBeenCalled()
  })

  test('env sebagian → pratinjau', async () => {
    process.env.OPENWA_URL = 'http://x'
    process.env.OPENWA_API_KEY = 'k'
    const f = vi.fn()
    expect(await sendWa('62812', 'x', f as unknown as typeof fetch)).toEqual({ status: 'pratinjau' })
    expect(f).not.toHaveBeenCalled()
  })

  test('DEMO_MODE=true tanpa WA_LIVE_ALLOWED → pratinjau walau env OpenWA lengkap', async () => {
    setEnv()
    process.env.DEMO_MODE = 'true'
    const f = vi.fn()
    expect(await sendWa('6281234566789', 'x', f as unknown as typeof fetch)).toEqual({ status: 'pratinjau' })
    process.env.WA_LIVE_ALLOWED = 'true' // hanya '1' yang diterima
    expect(await sendWa('6281234566789', 'x', f as unknown as typeof fetch)).toEqual({ status: 'pratinjau' })
    expect(f).not.toHaveBeenCalled()
  })

  test('DEMO_MODE=true + WA_LIVE_ALLOWED=1 → kirim sungguhan', async () => {
    setEnv()
    process.env.DEMO_MODE = 'true'
    process.env.WA_LIVE_ALLOWED = '1'
    const f = vi.fn(async () => new Response('{}', { status: 201 }))
    expect(await sendWa('6281234566789', 'x', f as unknown as typeof fetch)).toEqual({ status: 'terkirim' })
    expect(f).toHaveBeenCalledTimes(1)
  })

  test('request sesuai kontrak OpenWA', async () => {
    setEnv()
    const f = vi.fn(async () => new Response('{}', { status: 201 }))
    const r = await sendWa('6281234566789', 'halo', f as unknown as typeof fetch)
    expect(r).toEqual({ status: 'terkirim' })
    expect(f).toHaveBeenCalledTimes(1)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://localhost:2785/api/sessions/sess1/messages/send-text')
    expect(init.method).toBe('POST')
    const h = init.headers as Record<string, string>
    expect(h['X-API-Key']).toBe('secret-key')
    expect(h['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body as string)).toEqual({ chatId: '6281234566789@c.us', text: 'halo' })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  test('non-2xx → gagal tanpa membocorkan API key', async () => {
    setEnv()
    const f = vi.fn(async () => new Response('nope', { status: 500 }))
    const r = await sendWa('62812', 'x', f as unknown as typeof fetch)
    expect(r.status).toBe('gagal')
    expect(r.error).toContain('500')
    expect(r.error).not.toContain('secret-key')
  })

  test('fetch melempar error → gagal, tidak throw', async () => {
    setEnv()
    const f = vi.fn(async () => { throw new Error('ECONNREFUSED') })
    const r = await sendWa('62812', 'x', f as unknown as typeof fetch)
    expect(r.status).toBe('gagal')
    expect(r.error).toBeTruthy()
  })

  test('OpenWA timeout → gagal dalam ≤ 9 detik (Review Focus 4)', async () => {
    setEnv()
    const hang = () => new Promise<Response>(() => {})
    const t0 = Date.now()
    const r = await sendWa('62812', 'x', hang as unknown as typeof fetch)
    expect(r.status).toBe('gagal')
    expect(Date.now() - t0).toBeLessThan(9000)
  }, 10_000)
})
