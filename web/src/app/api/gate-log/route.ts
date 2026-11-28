import { ensureSeeded } from '@/lib/demo/ensure-seeded'
import { todayWIB } from '@/lib/domain/dates'
import { parseTowerFilters } from '@/lib/queries/filters'
import { getGateLog } from '@/lib/queries/tower'
import { scopeFromRequest } from '@/lib/session'
import { GATE_PAGE, GATE_TABS, gateLogSlice, type GateTab } from '@/lib/tower-view'

/**
 * Halaman berikutnya Log Gate-In: `?tab=today|upcoming|past&offset=10[&limit=10][&gudang=SDA&rentang=7]`.
 * Scope dari cookie (bukan query), aturan privasi sama dengan dasbor: nomor WA disamarkan, baris sandbox lain
 * tidak terlihat. Hanya kolom yang ditampilkan.
 */
export async function GET(req: Request) {
  const u = new URL(req.url)
  const tab = u.searchParams.get('tab') as GateTab | null
  const offset = Number(u.searchParams.get('offset') ?? '0')
  const limit = Number(u.searchParams.get('limit') ?? String(GATE_PAGE))
  if (!tab || !GATE_TABS.includes(tab) || !Number.isInteger(offset) || offset < 0
    || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return Response.json({ message: 'Parameter tab (today|upcoming|past), offset ≥ 0, limit 1–100.' }, { status: 400 })
  }
  await ensureSeeded()
  const filters = parseTowerFilters(Object.fromEntries(u.searchParams))
  const today = todayWIB()
  const rows = await getGateLog({ scope: scopeFromRequest(req), ...filters, today })
  return Response.json(gateLogSlice(rows, today, tab, offset, limit), { headers: { 'Cache-Control': 'private, no-store' } })
}
