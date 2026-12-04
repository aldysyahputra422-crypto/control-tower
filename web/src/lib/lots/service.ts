import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import {
  CHILLED_MAX_C, CHILLED_MIN_C, EXCURSION_MIN_CONSECUTIVE, FROZEN_MAX_C, LOT_DAILY_HOLD_LIMIT, WAREHOUSE_ORDER,
} from '@/lib/domain/constants'
import { executorById, executorLabel, lotExecutors } from '@/lib/domain/executors'
import { todayWIB } from '@/lib/domain/dates'
import { fefoStatus } from '@/lib/domain/fefo'
import {
  LOT_LIST_MAX, parseLotQuery, productionDate,
  type LotBatch, type LotDetail, type LotHold, type LotListItem, type LotSearchResult,
} from './view'

const DAY_MS = 86_400_000
const READING_MINUTES = 10
const dayNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY_MS
const rank = (c: string) => {
  const i = (WAREHOUSE_ORDER as readonly string[]).indexOf(c)
  return i < 0 ? 99 : i
}
const isDemo = () => process.env.DEMO_MODE === 'true'
/** Kuota tahan/lepas lot terpisah dari booking dan saran. */
const quotaKey = (scope: string) => `lot:${scope}`

type Ctx = { scope: string; today: string; now?: Date }

const toHold = (r: typeof t.lotHolds.$inferSelect): LotHold => {
  const e = executorById(r.actor)
  return { lotCode: r.lotCode, actor: r.actor, actorLabel: e ? executorLabel(e) : r.actor, at: r.createdAt.toISOString() }
}

/** Semua lot yang ditahan sesi ini. */
export async function listLotHolds(scope: string): Promise<LotHold[]> {
  const rows = await db.select().from(t.lotHolds).where(eq(t.lotHolds.scope, scope)).orderBy(asc(t.lotHolds.createdAt))
  return rows.map(toHold)
}

/**
 * Suhu ruang satu gudang × zona sejak `from` (awal hari terima, WIB) sampai `now`.
 * Menyimpang = ≥ 4 bacaan berturut-turut di luar target (sama dengan aturan kartu suhu); lonjakan pendek tidak dihitung.
 */
async function roomTemp(wh: string, zone: string, from: string, now: Date): Promise<LotBatch['temp']> {
  const res = await db.execute<{ first_ts: Date | string | null; out_n: string | number; episodes: string | number }>(sql`
    with r as (
      select ts, case when ${zone} = 'frozen' then celsius > ${FROZEN_MAX_C}
                      else celsius < ${CHILLED_MIN_C} or celsius > ${CHILLED_MAX_C} end as bad
      from temperature_readings
      where warehouse_code = ${wh} and zone = ${zone}
        and ts >= ${`${from}T00:00:00+07:00`}::timestamptz and ts <= ${now.toISOString()}::timestamptz
    ), g as (
      select bad, row_number() over (order by ts) - row_number() over (partition by bad order by ts) as grp from r
    ), e as (
      select count(*) as n from g where bad group by grp having count(*) >= ${EXCURSION_MIN_CONSECUTIVE}
    )
    select (select min(ts) from r) as first_ts, coalesce((select sum(n) from e), 0) as out_n, (select count(*) from e) as episodes`)
  const row = res.rows[0]
  if (!row?.first_ts) return { since: null, partial: false, status: 'tanpa-data', minutesOut: 0, episodes: 0 }
  const since = new Date(row.first_ts).toISOString()
  const episodes = Number(row.episodes)
  return {
    since,
    // bacaan suhu hanya disimpan 30 hari: bila lebih baru dari tanggal terima, status hanya untuk rentang yang ada
    partial: todayWIB(new Date(since)) > from,
    status: episodes > 0 ? 'menyimpang' : 'normal',
    minutesOut: Number(row.out_n) * READING_MINUTES,
    episodes,
  }
}

/** Detail satu lot di semua gudang; null bila lot tidak ada. */
export async function getLotDetail(lotCode: string, ctx: Ctx): Promise<LotDetail | null> {
  const { scope, today } = ctx
  const now = ctx.now ?? new Date()
  const rows = await db.select({
    b: t.batches, skuName: t.skus.name, zone: t.skus.zone, cost: t.skus.unitCostRp, shelf: t.skus.shelfLifeDays,
    whName: t.warehouses.name, fName: t.factories.name, fCity: t.factories.city,
  }).from(t.batches)
    .innerJoin(t.skus, eq(t.skus.code, t.batches.skuCode))
    .innerJoin(t.warehouses, eq(t.warehouses.code, t.batches.warehouseCode))
    .innerJoin(t.factories, eq(t.factories.code, t.batches.factoryCode))
    .where(eq(t.batches.lotCode, lotCode))
  if (!rows.length) return null

  const sjCodes = [...new Set(rows.map((r) => r.b.sjCode).filter((x): x is string => !!x))]
  const ships = sjCodes.length
    ? await db.select({
      s: t.shipments, fName: t.factories.name, whName: t.warehouses.name,
    }).from(t.shipments)
      .innerJoin(t.factories, eq(t.factories.code, t.shipments.factoryCode))
      .innerJoin(t.warehouses, eq(t.warehouses.code, t.shipments.warehouseCode))
      .where(inArray(t.shipments.sjCode, sjCodes))
    : []
  const ship = new Map(ships.map((x) => [x.s.sjCode, x]))

  const first = rows[0]
  const zone = first.zone as 'chilled' | 'frozen'
  const temps = new Map<string, LotBatch['temp']>()
  const batches: LotBatch[] = []
  for (const r of rows) {
    const b = r.b
    const key = `${b.warehouseCode}|${b.receivedDate}`
    if (!temps.has(key)) temps.set(key, await roomTemp(b.warehouseCode, zone, b.receivedDate, now))
    const s = b.sjCode ? ship.get(b.sjCode) : undefined
    const dep = s?.s.departedAt ?? null
    const arr = s?.s.arrivedAt ?? null
    batches.push({
      id: b.id, warehouseCode: b.warehouseCode, warehouseName: r.whName, qtyCartons: b.qtyCartons,
      valueRp: b.qtyCartons * r.cost, expiry: b.expiryDate, daysLeft: dayNum(b.expiryDate) - dayNum(today),
      damaged: b.damaged, status: fefoStatus(b.expiryDate, today, b.damaged), receivedDate: b.receivedDate,
      inbound: s ? {
        sjCode: s.s.sjCode, route: `${s.fName} → ${s.whName}`,
        departedAt: dep?.toISOString() ?? null, arrivedAt: arr?.toISOString() ?? null,
        hours: dep && arr ? (arr.getTime() - dep.getTime()) / 3_600_000 : null, targetHours: Number(s.s.targetHours),
      } : null,
      temp: temps.get(key)!,
    })
  }
  batches.sort((a, b) => b.qtyCartons - a.qtyCartons || rank(a.warehouseCode) - rank(b.warehouseCode) || a.id.localeCompare(b.id))

  const [holdRow] = await db.select().from(t.lotHolds).where(and(eq(t.lotHolds.scope, scope), eq(t.lotHolds.lotCode, lotCode)))
  const heldLots = new Set((await db.select({ lot: t.lotHolds.lotCode }).from(t.lotHolds).where(eq(t.lotHolds.scope, scope))).map((x) => x.lot))
  const siblings = await db.select({ lot: t.batches.lotCode, qty: t.batches.qtyCartons, expiry: t.batches.expiryDate, damaged: t.batches.damaged })
    .from(t.batches).where(and(eq(t.batches.skuCode, first.b.skuCode), sql`${t.batches.lotCode} <> ${lotCode}`))
  const free = siblings.filter((x) => !heldLots.has(x.lot) && fefoStatus(x.expiry, today, x.damaged) !== 'hitam')

  const whOrder = [...new Map<string, number>(batches.map((b) => [b.warehouseCode, 0]))].map(([c]) => c)
  const byCartons = whOrder
    .map((c) => ({ c, n: batches.filter((b) => b.warehouseCode === c).reduce((a, b) => a + b.qtyCartons, 0) }))
    .sort((a, b) => b.n - a.n || rank(a.c) - rank(b.c))
    .map((x) => x.c)

  return {
    lotCode,
    factory: { code: first.b.factoryCode, name: first.fName, city: first.fCity },
    productionDate: productionDate(batches.map((b) => b.expiry).sort()[0], first.shelf),
    sku: { code: first.b.skuCode, name: first.skuName, zone },
    expiry: batches.map((b) => b.expiry).sort()[0],
    batches,
    totalCartons: batches.reduce((a, b) => a + b.qtyCartons, 0),
    totalValueRp: batches.reduce((a, b) => a + b.valueRp, 0),
    hold: holdRow ? toHold(holdRow) : null,
    others: { lots: new Set(free.map((x) => x.lot)).size, cartons: free.reduce((a, x) => a + x.qty, 0) },
    executors: lotExecutors(byCartons).map((e) => ({ id: e.id, label: executorLabel(e) })),
  }
}

/** Kode gudang yang menyimpan lot (urut karton terbanyak); kosong bila lot tidak ada. */
export async function lotWarehouses(lotCode: string): Promise<string[]> {
  const rows = await db.select({ wh: t.batches.warehouseCode, n: sql<number>`sum(${t.batches.qtyCartons})::int` })
    .from(t.batches).where(eq(t.batches.lotCode, lotCode)).groupBy(t.batches.warehouseCode)
  return rows.sort((a, b) => b.n - a.n || rank(a.wh) - rank(b.wh)).map((r) => r.wh)
}

/**
 * Cari nomor batch, kode lot, atau nama/kode SKU. Satu lot cocok → detail lot; beberapa → daftar
 * (paling dekat kedaluwarsa dulu, maks 8). `ms` = waktu server terukur untuk seluruh pencarian.
 */
export async function searchLots(raw: string, ctx: Ctx): Promise<LotSearchResult | null> {
  const t0 = performance.now()
  const q = parseLotQuery(raw)
  if (!q) return null
  const ms = () => Math.round(performance.now() - t0)
  const query = raw.trim()

  let lotCode: string | null = null
  if (q.kind === 'lot') lotCode = q.lotCode
  else if (q.kind === 'batch') {
    const [b] = await db.select({ lot: t.batches.lotCode }).from(t.batches).where(eq(t.batches.id, q.batchId))
    lotCode = b?.lot ?? null
  } else {
    const cond = q.words.map((w) => sql`(${t.skus.name} ilike ${`%${w}%`} or ${t.skus.code} ilike ${`%${w}%`} or ${t.batches.lotCode} ilike ${`%${w}%`})`)
    const rows = await db.select({
      lot: t.batches.lotCode, skuName: t.skus.name, shelf: t.skus.shelfLifeDays, fName: t.factories.name,
      wh: t.batches.warehouseCode, qty: t.batches.qtyCartons, expiry: t.batches.expiryDate, damaged: t.batches.damaged,
    }).from(t.batches)
      .innerJoin(t.skus, eq(t.skus.code, t.batches.skuCode))
      .innerJoin(t.factories, eq(t.factories.code, t.batches.factoryCode))
      .where(and(...cond))
    const lots = new Map<string, typeof rows>()
    for (const r of rows) lots.set(r.lot, [...(lots.get(r.lot) ?? []), r])
    if (lots.size === 1) lotCode = [...lots.keys()][0]
    else if (lots.size > 1) {
      const held = new Set((await listLotHolds(ctx.scope)).map((h) => h.lotCode))
      const items: LotListItem[] = [...lots].map(([lot, rs]) => {
        const expiry = rs.map((r) => r.expiry).sort()[0]
        return {
          lotCode: lot, skuName: rs[0].skuName, factoryName: rs[0].fName, productionDate: productionDate(expiry, rs[0].shelf), expiry,
          daysLeft: dayNum(expiry) - dayNum(ctx.today),
          status: fefoStatus(expiry, ctx.today, rs.every((r) => r.damaged)),
          warehouses: new Set(rs.map((r) => r.wh)).size, cartons: rs.reduce((a, r) => a + r.qty, 0), held: held.has(lot),
        }
      }).sort((a, b) => (a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : a.lotCode.localeCompare(b.lotCode)))
      return { kind: 'list', query, lots: items.slice(0, LOT_LIST_MAX), total: items.length, ms: ms() }
    }
  }
  const lot = lotCode ? await getLotDetail(lotCode, ctx) : null
  return lot ? { kind: 'lot', lot, ms: ms() } : { kind: 'none', query, ms: ms() }
}

export type HoldResult =
  | { result: 'ok'; hold: LotHold }
  | { result: 'conflict'; hold: LotHold | null }
  | { result: 'rate_limited' }

async function countAttempt(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], scope: string, today: string) {
  const [att] = await tx.insert(t.attempts).values({ scope: quotaKey(scope), day: today, count: 1 })
    .onConflictDoUpdate({ target: [t.attempts.scope, t.attempts.day], set: { count: sql`${t.attempts.count} + 1` } })
    .returning({ count: t.attempts.count })
  return isDemo() && att.count > LOT_DAILY_HOLD_LIMIT
}

/** Tahan lot untuk sesi ini. Validasi lot & pelaksana oleh pemanggil. Tahan ganda → conflict (tahanan yang ada). */
export async function holdLot(input: { lotCode: string; actor: string }, ctx: { scope: string; today: string }): Promise<HoldResult> {
  return db.transaction(async (tx) => {
    if (await countAttempt(tx, ctx.scope, ctx.today)) return { result: 'rate_limited' }
    const [row] = await tx.insert(t.lotHolds).values({ scope: ctx.scope, lotCode: input.lotCode, actor: input.actor })
      .onConflictDoNothing().returning()
    if (row) return { result: 'ok', hold: toHold(row) }
    const [cur] = await tx.select().from(t.lotHolds).where(and(eq(t.lotHolds.scope, ctx.scope), eq(t.lotHolds.lotCode, input.lotCode)))
    return { result: 'conflict', hold: cur ? toHold(cur) : null }
  })
}

/** Lepas tahanan lot milik sesi ini. */
export async function releaseLot(lotCode: string, ctx: { scope: string; today: string }): Promise<'ok' | 'not_held' | 'rate_limited'> {
  return db.transaction(async (tx) => {
    if (await countAttempt(tx, ctx.scope, ctx.today)) return 'rate_limited'
    const rows = await tx.delete(t.lotHolds)
      .where(and(eq(t.lotHolds.scope, ctx.scope), eq(t.lotHolds.lotCode, lotCode))).returning({ id: t.lotHolds.id })
    return rows.length ? 'ok' : 'not_held'
  })
}
