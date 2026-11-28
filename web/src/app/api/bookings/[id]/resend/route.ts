import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { bookings } from '@/lib/db/schema'
import { UUID_PARAM } from '@/lib/booking/http'
import { normalizePhone } from '@/lib/domain/phone'
import { scopeFromRequest } from '@/lib/session'
import { sendWa } from '@/lib/wa/openwa'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'


export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await ensureSeeded()
  const { id } = await ctx.params
  const notFound = () => Response.json({ message: 'Booking tidak ditemukan.' }, { status: 404 })
  if (!UUID_PARAM.test(id)) return notFound()
  const [b] = await db.select().from(bookings)
    .where(and(eq(bookings.id, id), eq(bookings.scope, scopeFromRequest(req))))
  if (!b || !b.waText) return notFound()
  const wa = await sendWa(normalizePhone(b.phone) ?? b.phone, b.waText)
  await db.update(bookings).set({ waStatus: wa.status }).where(eq(bookings.id, b.id))
  return Response.json({ wa: { status: wa.status, text: b.waText } })
}
