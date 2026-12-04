import { todayWIB } from '@/lib/domain/dates'
import { lotExecutors } from '@/lib/domain/executors'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'
import { holdLot, listLotHolds, lotWarehouses, releaseLot } from '@/lib/lots/service'
import { LOT_CODE_RE } from '@/lib/lots/view'
import { scopeFromRequest } from '@/lib/session'

const fail = (status: number, reason: string, message: string) =>
  Response.json({ result: 'invalid', reason, message }, { status })
const limited = () => Response.json({ result: 'rate_limited', message: 'Terlalu banyak perubahan tahanan hari ini. Coba lagi besok.' }, { status: 429 })
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

async function readLot(req: Request): Promise<{ lotCode: string; actor: string } | Response> {
  const body = await req.json().catch(() => null) as { lotCode?: unknown; actor?: unknown } | null
  if (!body || typeof body !== 'object') return fail(400, 'bad_request', 'Permintaan tidak valid.')
  const lotCode = str(body.lotCode).toUpperCase()
  if (!LOT_CODE_RE.test(lotCode)) return fail(400, 'lot_invalid', 'Kode lot tidak dikenali.')
  return { lotCode, actor: str(body.actor) }
}

/** Lot yang ditahan sesi pemanggil. */
export async function GET(req: Request) {
  await ensureSeeded()
  return Response.json({ holds: await listLotHolds(scopeFromRequest(req)) })
}

/** Tahan satu lot (semua batch-nya di semua gudang) untuk sesi ini. Pelaksana: QA / kepala gudang yang menyimpan lot. */
export async function POST(req: Request) {
  await ensureSeeded()
  const input = await readLot(req)
  if (input instanceof Response) return input
  if (!input.actor) return fail(400, 'actor_required', 'Pilih siapa yang menahan lot ini.')
  const whs = await lotWarehouses(input.lotCode)
  if (!whs.length) return fail(404, 'lot_unknown', 'Lot ini tidak ada di stok gudang mana pun.')
  if (!lotExecutors(whs).some((e) => e.id === input.actor)) return fail(400, 'actor_invalid', 'Pelaksana ini tidak ada di daftar untuk lot ini.')

  const r = await holdLot(input, { scope: scopeFromRequest(req), today: todayWIB() })
  if (r.result === 'rate_limited') return limited()
  if (r.result === 'conflict') return Response.json({ result: 'conflict', hold: r.hold, message: 'Lot ini sudah ditahan. Muat ulang halaman.' }, { status: 409 })
  return Response.json({ result: 'ok', hold: r.hold })
}

/** Lepas tahanan lot milik sesi ini. */
export async function DELETE(req: Request) {
  await ensureSeeded()
  const input = await readLot(req)
  if (input instanceof Response) return input
  const r = await releaseLot(input.lotCode, { scope: scopeFromRequest(req), today: todayWIB() })
  if (r === 'rate_limited') return limited()
  if (r === 'not_held') return Response.json({ result: 'conflict', message: 'Lot ini tidak sedang ditahan.' }, { status: 409 })
  return Response.json({ result: 'ok' })
}
