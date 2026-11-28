import { BOOKING_STATUSES, setBookingStatus, type BookingStatus } from '@/lib/booking/service'
import { UUID_PARAM } from '@/lib/booking/http'
import { scopeFromRequest } from '@/lib/session'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'


export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await ensureSeeded()
  const { id } = await ctx.params
  const body = await req.json().catch(() => null) as { status?: unknown } | null
  const status = body?.status
  if (typeof status !== 'string' || !BOOKING_STATUSES.includes(status as BookingStatus)) {
    return Response.json({ message: 'Status tidak valid.' }, { status: 400 })
  }
  const r = UUID_PARAM.test(id) ? await setBookingStatus(id, scopeFromRequest(req), status as BookingStatus) : null
  if (!r || r.result === 'not_found') return Response.json({ message: 'Booking tidak ditemukan.' }, { status: 404 })
  if (r.result === 'conflict') return Response.json({ message: 'Status sudah berubah, muat ulang halaman.' }, { status: 409 })
  return Response.json({ id: r.row.id, status: r.row.status })
}
