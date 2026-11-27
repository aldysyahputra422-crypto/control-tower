import { describe, expect, it } from 'vitest'
import { GUIDE_BOOT, GUIDE_HIDE_STYLE_ID, GUIDE_KEY, readGuideOpen, writeGuideOpen } from '@/lib/guide'

function memStore() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  }
}
const throwing = {
  getItem: () => { throw new Error('SecurityError') },
  setItem: () => { throw new Error('QuotaExceededError') },
  removeItem: () => { throw new Error('SecurityError') },
}

describe('panel "Cara membaca" di localStorage', () => {
  it('kunjungan pertama → terbuka', () => {
    expect(readGuideOpen(memStore())).toBe(true)
  })
  it('ditutup → tersimpan "closed" → tetap tertutup; dibuka lagi → kunci dihapus', () => {
    const s = memStore()
    writeGuideOpen(s, false)
    expect(s.m.get(GUIDE_KEY)).toBe('closed')
    expect(readGuideOpen(s)).toBe(false)
    writeGuideOpen(s, true)
    expect(s.m.has(GUIDE_KEY)).toBe(false)
    expect(readGuideOpen(s)).toBe(true)
  })
  it('penyimpanan tidak ada atau melempar → terbuka, tanpa error', () => {
    expect(readGuideOpen(null)).toBe(true)
    expect(readGuideOpen(undefined)).toBe(true)
    expect(readGuideOpen(throwing)).toBe(true)
    expect(() => writeGuideOpen(throwing, false)).not.toThrow()
    expect(() => writeGuideOpen(null, false)).not.toThrow()
  })
})

describe('skrip sebelum hidrasi', () => {
  const run = (stored: string | null, throws = false) => {
    const appended: { id: string; textContent: string }[] = []
    const localStorage = { getItem: (k: string) => { if (throws) throw new Error('blocked'); return k === GUIDE_KEY ? stored : null } }
    const document = {
      createElement: () => ({ id: '', textContent: '' }),
      head: { appendChild: (el: { id: string; textContent: string }) => appended.push(el) },
    }
    new Function('localStorage', 'document', GUIDE_BOOT)(localStorage, document)
    return appended
  }
  it('pernah ditutup → gaya penyembunyi dipasang', () => {
    const a = run('closed')
    expect(a).toHaveLength(1)
    expect(a[0].id).toBe(GUIDE_HIDE_STYLE_ID)
    expect(a[0].textContent).toBe('#cara-membaca{display:none}')
  })
  it('kunjungan pertama / penyimpanan diblokir → tidak ada apa-apa', () => {
    expect(run(null)).toHaveLength(0)
    expect(run(null, true)).toHaveLength(0)
  })
})
