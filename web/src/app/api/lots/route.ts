import { todayWIB } from '@/lib/domain/dates'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'
import { searchLots } from '@/lib/lots/service'
import { LOT_QUERY_MAX } from '@/lib/lots/view'
import { scopeFromRequest } from '@/lib/session'

/** Cari lot: `?q=` nomor batch, kode lot, atau nama SKU. Status tahanan dibaca untuk sesi pemanggil. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get('q') ?? ''
  if (!q.trim() || q.length > LOT_QUERY_MAX) {
    return Response.json({ result: 'invalid', reason: 'query_invalid', message: 'Ketik nomor batch, kode lot, atau nama SKU.' }, { status: 400 })
  }
  await ensureSeeded()
  const r = await searchLots(q, { scope: scopeFromRequest(req), today: todayWIB() })
  if (!r) return Response.json({ result: 'invalid', reason: 'query_invalid', message: 'Ketik nomor batch, kode lot, atau nama SKU.' }, { status: 400 })
  return Response.json({ result: 'ok', ...r })
}
