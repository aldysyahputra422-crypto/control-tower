import { and, inArray, or, eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { bookings } from '@/lib/db/schema'
import { photoStore } from '@/lib/storage/photos'
import { scopeFromRequest } from '@/lib/session'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'


export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params
  await ensureSeeded()
  const notFound = () => new Response('Not found', { status: 404 })
  if (!/^[A-Za-z0-9._-]+$/.test(key) || key.includes('..')) return notFound()
  const scopes = Array.from(new Set(['shared', scopeFromRequest(req)]))
  const [ref] = await db.select({ id: bookings.id }).from(bookings).where(and(
    inArray(bookings.scope, scopes),
    or(eq(bookings.photoTruckKey, key), eq(bookings.photoDocKey, key)),
  )).limit(1)
  if (!ref) return notFound()
  const photo = await photoStore.get(key)
  if (!photo) return notFound()
  return new Response(photo.data as BodyInit, {
    headers: { 'Content-Type': photo.contentType, 'Cache-Control': 'private, max-age=3600' },
  })
}
