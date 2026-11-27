import { afterEach, describe, expect, it } from 'vitest'
import { isUuid, resolveSid, scopeFromRequest, scopeFromSid } from '@/lib/session'
import { proxy } from '@/proxy'
import { NextRequest } from 'next/server'

const UUID = '3f2b8c1e-6d4a-4b7e-9c2a-1d5e7f8a9b0c'
const prev = process.env.DEMO_MODE
afterEach(() => { if (prev === undefined) delete process.env.DEMO_MODE; else process.env.DEMO_MODE = prev })

describe('session helper', () => {
  it('isUuid / resolveSid: UUID valid dipertahankan, selain itu diganti', () => {
    expect(isUuid(UUID)).toBe(true)
    expect(isUuid('shared')).toBe(false)
    expect(resolveSid(UUID)).toEqual({ sid: UUID, fresh: false })
    for (const bad of ['shared', 'abc', '', undefined, null, `${UUID}x`]) {
      const r = resolveSid(bad)
      expect(r.fresh).toBe(true)
      expect(isUuid(r.sid)).toBe(true)
    }
  })

  it('scope: non-demo selalu shared; demo = cookie UUID, tidak pernah literal shared', () => {
    delete process.env.DEMO_MODE
    expect(scopeFromSid(UUID)).toBe('shared')
    process.env.DEMO_MODE = 'true'
    expect(scopeFromSid(UUID)).toBe(UUID)
    const s = scopeFromSid('shared')
    expect(s).not.toBe('shared')
    expect(isUuid(s)).toBe(true)
    const req = new Request('http://x/', { headers: { cookie: `a=1; ct_sid=${UUID}` } })
    expect(scopeFromRequest(req)).toBe(UUID)
    expect(scopeFromRequest(new Request('http://x/', { headers: { cookie: 'ct_sid=shared' } }))).not.toBe('shared')
  })

  it('proxy: set cookie bila tidak ada / tidak valid, biarkan bila valid', () => {
    const none = proxy(new NextRequest('http://x/'))
    const c = none.cookies.get('ct_sid')
    expect(isUuid(c?.value)).toBe(true)
    expect(c).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 })
    const bad = proxy(new NextRequest('http://x/', { headers: { cookie: 'ct_sid=shared' } }))
    expect(isUuid(bad.cookies.get('ct_sid')?.value)).toBe(true)
    const ok = proxy(new NextRequest('http://x/', { headers: { cookie: `ct_sid=${UUID}` } }))
    expect(ok.cookies.get('ct_sid')).toBeUndefined()
  })
})
