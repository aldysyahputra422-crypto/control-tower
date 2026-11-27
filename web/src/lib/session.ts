import { cookies } from 'next/headers'

export const SID_COOKIE = 'ct_sid'
export const SID_MAX_AGE = 60 * 60 * 24 * 30

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v)

/** Nilai ct_sid yang dipakai: yang ada bila UUID valid, selain itu UUID baru. */
export function resolveSid(existing: string | undefined | null): { sid: string; fresh: boolean } {
  if (isUuid(existing)) return { sid: existing, fresh: false }
  return { sid: crypto.randomUUID(), fresh: true }
}

export const sidCookieOptions = () => ({
  httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production',
  path: '/', maxAge: SID_MAX_AGE,
})

const demoMode = () => process.env.DEMO_MODE === 'true'

/** Scope dari nilai cookie mentah. Non-demo → 'shared'; demo → UUID valid (tidak pernah 'shared'). */
export function scopeFromSid(raw: string | undefined | null): string {
  if (!demoMode()) return 'shared'
  return resolveSid(raw).sid
}

function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return undefined
}

/** Untuk route handler: scope dari header Cookie request (tidak pernah dari body/query). */
export function scopeFromRequest(req: Request): string {
  return scopeFromSid(readCookie(req.headers.get('cookie'), SID_COOKIE))
}

/** Untuk server component / konteks request Next. */
export async function getScope(): Promise<string> {
  return scopeFromSid((await cookies()).get(SID_COOKIE)?.value)
}
