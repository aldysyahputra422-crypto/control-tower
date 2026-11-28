import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { shipments, warehouses } from '@/lib/db/schema'
import { scopeFromRequest } from '@/lib/session'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'


export async function GET(req: Request) {
  // baca request lebih dulu agar route ini tetap dinamis (bukan diprerender saat build)
  const scope = scopeFromRequest(req)
  if (process.env.DEMO_MODE !== 'true') return Response.json([])
  await ensureSeeded()
  const scopes = Array.from(new Set(['shared', scope]))
  const rows = await db.select({
    sjCode: shipments.sjCode, warehouseCode: shipments.warehouseCode,
    warehouseName: warehouses.name, date: shipments.plannedDate,
  }).from(shipments).innerJoin(warehouses, eq(warehouses.code, shipments.warehouseCode))
    .where(and(
      eq(shipments.demo, true),
      sql`not exists (select 1 from bookings b where b.sj_code = ${shipments.sjCode}
        and b.scope in (${sql.join(scopes.map((s) => sql`${s}`), sql`, `)}))`,
    ))
    .orderBy(asc(shipments.warehouseCode), asc(shipments.sjCode)).limit(3)
  return Response.json(rows)
}
