import { BOOKING_STATUSES, setBookingStatus, type BookingStatus } from '@/lib/booking/service'
import { UUID_PARAM } from '@/lib/booking/http'
import { scopeFromRequest } from '@/lib/session'


export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const body = await req.json().catch(() => null) as { status?: unknown } | null
  const status = body?.status
  if (typeof status !== 'string' || !BOOKING_STATUSES.includes(status as BookingStatus)) {
    return Response.json({ message: 'Status tidak valid.' }, { status: 400 })
  }
  const row = UUID_PARAM.test(id) ? await setBookingStatus(id, scopeFromRequest(req), status as BookingStatus) : null
  if (!row) return Response.json({ message: 'Booking tidak ditemukan.' }, { status: 404 })
  return Response.json({ id: row.id, status: row.status })
}
