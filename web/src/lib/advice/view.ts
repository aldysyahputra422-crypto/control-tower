// Tampilan log saran (dipakai komponen klien; tanpa impor DB).
import { formatDateShort } from '@/lib/format'
import { todayWIB } from '@/lib/domain/dates'

export type AdviceStep = 'dikerjakan' | 'selesai'
export type AdviceLogEntry = { adviceKey: string; status: AdviceStep; actor: string; actorLabel: string; at: string }

/** Langkah satu saran, urut dikerjakan → selesai (paling banyak satu per status). */
export function stepsOf(log: AdviceLogEntry[], key: string): AdviceLogEntry[] {
  const own = log.filter((e) => e.adviceKey === key)
  return (['dikerjakan', 'selesai'] as const).flatMap((s) => own.find((e) => e.status === s) ?? [])
}

export function statusOf(log: AdviceLogEntry[], key: string): AdviceStep | null {
  const steps = stepsOf(log, key)
  return steps.length ? steps[steps.length - 1].status : null
}

/** Berapa saran yang tampil sudah ditangani (dikerjakan atau selesai), dan berapa yang selesai. */
export function handledCount(log: AdviceLogEntry[], keys: string[]): { handled: number; done: number; total: number } {
  const st = keys.map((k) => statusOf(log, k))
  return { handled: st.filter((s) => s !== null).length, done: st.filter((s) => s === 'selesai').length, total: keys.length }
}

const hhmm = (d: Date) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(d).replace(':', '.')

/** "09.12 WIB"; hari lain: "3 Des · 09.12 WIB". */
export function formatActionTime(iso: string, today: string): string {
  const d = new Date(iso)
  const day = todayWIB(d)
  return day === today ? `${hhmm(d)} WIB` : `${formatDateShort(day)} · ${hhmm(d)} WIB`
}

export const STEP_WORD: Record<AdviceStep, string> = { dikerjakan: 'Dikerjakan', selesai: 'Selesai' }
