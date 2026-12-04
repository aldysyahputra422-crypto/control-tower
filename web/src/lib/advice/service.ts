import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { adviceActions, attempts } from '@/lib/db/schema'
import { ADVICE_DAILY_ACTION_LIMIT } from '@/lib/domain/constants'
import { executorById, executorLabel } from '@/lib/domain/executors'
import type { AdviceLogEntry } from './view'

export type AdviceStatus = 'dikerjakan' | 'selesai'
export const ADVICE_STATUSES: readonly AdviceStatus[] = ['dikerjakan', 'selesai']

/** Status yang harus sudah tercapai sebelum status ini boleh dicatat (null = belum ada catatan). */
export const ADVICE_STATUS_FROM: Record<AdviceStatus, AdviceStatus | null> = { dikerjakan: null, selesai: 'dikerjakan' }

export type AdviceActionRow = { adviceKey: string; status: AdviceStatus; actor: string; at: string }

export type RecordResult =
  | { result: 'ok'; row: AdviceActionRow }
  | { result: 'conflict'; current: AdviceStatus | null }
  | { result: 'rate_limited' }
  /** "selesai" hanya oleh pelaksana yang mencatat "dikerjakan". */
  | { result: 'actor_mismatch'; actor: string }

const isDemo = () => process.env.DEMO_MODE === 'true'
/** Kuota terpisah dari booking: kunci attempts diberi awalan agar dua hitungan tidak tercampur. */
const quotaKey = (scope: string) => `advice:${scope}`

const toRow = (r: typeof adviceActions.$inferSelect): AdviceActionRow => ({
  adviceKey: r.adviceKey, status: r.status as AdviceStatus, actor: r.actor, at: r.createdAt.toISOString(),
})

/** Baris log + label pelaksana untuk tampilan ("Rina, Admin Gudang Sidoarjo"). */
export function withLabel(r: AdviceActionRow): AdviceLogEntry {
  const e = executorById(r.actor)
  return { ...r, actorLabel: e ? executorLabel(e) : r.actor }
}

/** Status terakhir satu saran dari daftar catatannya. */
export function currentStatus(rows: { status: string }[]): AdviceStatus | null {
  if (rows.some((r) => r.status === 'selesai')) return 'selesai'
  if (rows.some((r) => r.status === 'dikerjakan')) return 'dikerjakan'
  return null
}

/** Log saran milik scope, urut waktu. */
export async function listAdviceActions(scope: string): Promise<AdviceActionRow[]> {
  const rows = await db.select().from(adviceActions).where(eq(adviceActions.scope, scope))
    .orderBy(asc(adviceActions.createdAt), asc(adviceActions.status))
  return rows.map(toRow)
}

/**
 * Catat satu langkah: belum → dikerjakan → selesai, tanpa lompat dan tanpa ganda.
 * Kunci advisory per scope|saran membuat klik ganda / dua tab tidak bisa mencatat dua kali.
 * Validasi kunci saran dan pelaksana dilakukan pemanggil (butuh saran yang sedang tampil).
 */
export async function recordAdviceAction(
  input: { adviceKey: string; status: AdviceStatus; actor: string },
  ctx: { scope: string; today: string },
): Promise<RecordResult> {
  const { scope, today } = ctx
  return db.transaction(async (tx) => {
    const [att] = await tx.insert(attempts).values({ scope: quotaKey(scope), day: today, count: 1 })
      .onConflictDoUpdate({ target: [attempts.scope, attempts.day], set: { count: sql`${attempts.count} + 1` } })
      .returning({ count: attempts.count })
    if (isDemo() && att.count > ADVICE_DAILY_ACTION_LIMIT) return { result: 'rate_limited' }

    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`advice|${scope}|${input.adviceKey}`}))`)
    const existing = await tx.select({ status: adviceActions.status, actor: adviceActions.actor }).from(adviceActions)
      .where(and(eq(adviceActions.scope, scope), eq(adviceActions.adviceKey, input.adviceKey)))
    const current = currentStatus(existing)
    if (current !== ADVICE_STATUS_FROM[input.status]) return { result: 'conflict', current }
    const started = existing.find((r) => r.status === 'dikerjakan')
    if (input.status === 'selesai' && started && started.actor !== input.actor) return { result: 'actor_mismatch', actor: started.actor }

    const [row] = await tx.insert(adviceActions)
      .values({ scope, adviceKey: input.adviceKey, status: input.status, actor: input.actor })
      .returning()
    return { result: 'ok', row: toRow(row) }
  })
}
