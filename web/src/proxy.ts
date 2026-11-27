import { NextResponse, type NextRequest } from 'next/server'
import { SID_COOKIE, resolveSid, sidCookieOptions } from '@/lib/session'

/** Pasang cookie sesi sandbox `ct_sid` bila belum ada atau bukan UUID valid. */
export function proxy(req: NextRequest) {
  const { sid, fresh } = resolveSid(req.cookies.get(SID_COOKIE)?.value)
  if (!fresh) return NextResponse.next()
  // teruskan juga ke handler di request yang sama (cookie belum ada di request ini)
  const headers = new Headers(req.headers)
  const rest = (headers.get('cookie') ?? '').split(';').map((s) => s.trim())
    .filter((s) => s && !s.startsWith(`${SID_COOKIE}=`))
  headers.set('cookie', [...rest, `${SID_COOKIE}=${sid}`].join('; '))
  const res = NextResponse.next({ request: { headers } })
  res.cookies.set(SID_COOKIE, sid, sidCookieOptions())
  return res
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] }
