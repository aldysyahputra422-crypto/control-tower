import { getOccupancy } from '@/lib/booking/service'
import { scopeFromRequest } from '@/lib/session'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'


export async function GET(req: Request) {
  const u = new URL(req.url)
  const warehouse = u.searchParams.get('warehouse')?.trim()
  const date = u.searchParams.get('date')?.trim()
  if (!warehouse || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ message: 'Parameter warehouse dan date (YYYY-MM-DD) wajib.' }, { status: 400 })
  }
  await ensureSeeded()
  return Response.json(await getOccupancy(scopeFromRequest(req), warehouse, date))
}
