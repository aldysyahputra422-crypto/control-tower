import { ADVICE_STATUSES, listAdviceActions, recordAdviceAction, withLabel, type AdviceStatus } from '@/lib/advice/service'
import { adviceKey } from '@/lib/domain/advisor'
import { todayWIB } from '@/lib/domain/dates'
import { executorById, executorLabel, executorsFor } from '@/lib/domain/executors'
import { parseTowerFilters } from '@/lib/queries/filters'
import { getTowerData } from '@/lib/queries/tower'
import { scopeFromRequest } from '@/lib/session'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'

const fail = (status: number, reason: string, message: string, extra: object = {}) =>
  Response.json({ result: 'invalid', reason, message, ...extra }, { status })

/** Log saran milik sesi pemanggil (scope dari cookie). */
export async function GET(req: Request) {
  await ensureSeeded()
  const rows = await listAdviceActions(scopeFromRequest(req))
  return Response.json({ actions: rows.map(withLabel) })
}

type Body = { adviceKey?: unknown; status?: unknown; actor?: unknown; gudang?: unknown; rentang?: unknown }
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/**
 * Catat "dikerjakan" / "selesai" untuk satu saran yang sedang tampil.
 * `gudang`/`rentang` = filter halaman pemanggil, supaya kunci dicocokkan dengan daftar saran yang sama.
 */
export async function POST(req: Request) {
  await ensureSeeded()
  const body = await req.json().catch(() => null) as Body | null
  if (!body || typeof body !== 'object') return fail(400, 'bad_request', 'Permintaan tidak valid.')
  const key = str(body.adviceKey)
  const status = str(body.status)
  const actor = str(body.actor)
  if (!key || key.length > 120) return fail(400, 'advice_required', 'Saran tidak dikenali.')
  if (!ADVICE_STATUSES.includes(status as AdviceStatus)) return fail(400, 'status_invalid', 'Status tidak valid.')
  if (!actor) return fail(400, 'actor_required', 'Pilih pelaksana dulu.')

  const scope = scopeFromRequest(req)
  const today = todayWIB()
  const filters = parseTowerFilters({ gudang: str(body.gudang) || undefined, rentang: str(body.rentang) || undefined })
  const { advice } = await getTowerData({ scope, ...filters, today })
  const a = advice.find((x) => adviceKey(x) === key)
  if (!a) return fail(404, 'advice_unknown', 'Saran ini sudah tidak ada di daftar. Muat ulang halaman.')
  if (!executorsFor(a).some((e) => e.id === actor)) {
    return fail(400, 'actor_invalid', 'Pelaksana ini tidak ada di daftar untuk saran ini.')
  }

  const r = await recordAdviceAction({ adviceKey: key, status: status as AdviceStatus, actor }, { scope, today })
  if (r.result === 'rate_limited') {
    return Response.json({ result: 'rate_limited', message: 'Terlalu banyak catatan hari ini. Coba lagi besok.' }, { status: 429 })
  }
  if (r.result === 'actor_mismatch') {
    const who = executorById(r.actor)
    return fail(400, 'actor_mismatch', `Tandai selesai oleh pelaksana yang sama${who ? ` (${executorLabel(who)})` : ''}.`)
  }
  if (r.result === 'conflict') {
    return Response.json({
      result: 'conflict', current: r.current,
      message: r.current === 'selesai' ? 'Saran ini sudah ditandai selesai.'
        : r.current === 'dikerjakan' ? 'Saran ini sudah ditandai dikerjakan. Muat ulang halaman.'
          : 'Tandai dikerjakan dulu sebelum selesai.',
    }, { status: 409 })
  }
  return Response.json({ result: 'ok', action: withLabel(r.row) })
}
