import { SLOT_WINDOWS } from './constants'

/** Satu jadwal defrost harian (jam WIB 'HH:MM', lama menit). */
export type DefrostEntry = { warehouseCode: string; zone: 'chilled' | 'frozen'; startTime: string; minutes: number }

const DAY_MIN = 24 * 60
/** Jeda sebelum dan sesudah jam bongkar: pintu baru benar-benar tertutup dan suhu pulih. */
export const UNLOAD_BUFFER_MIN = 30
/** Jarak minimum antar-defrost di ruang yang sama (mulai ke mulai). */
export const DEFROST_MIN_GAP_MIN = 180
/** Saran jam baru selalu di kelipatan 30 menit. */
const STEP_MIN = 30

/** '09:30' atau '09.30' → 570. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(/[:.]/).map(Number)
  return h * 60 + m
}

/** 570 → '09.30' (penulisan jam Indonesia). */
export function minutesLabel(min: number): string {
  const m = ((min % DAY_MIN) + DAY_MIN) % DAY_MIN
  return `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`
}

/** Jam bongkar truk dalam menit sejak 00.00, diturunkan dari SLOT_WINDOWS ('08.00–11.00'). */
export const UNLOADING_WINDOWS: readonly { slot: 1 | 2; start: number; end: number }[] = ([1, 2] as const).map((slot) => {
  const [a, b] = SLOT_WINDOWS[slot].split('–')
  return { slot, start: toMinutes(a), end: toMinutes(b) }
})

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && a1 > b0

/** Jendela defrost [mulai, mulai + lama) menyentuh jam bongkar mana pun. */
export function clashesUnloading(startMin: number, minutes: number): boolean {
  return UNLOADING_WINDOWS.some((w) => overlaps(startMin, startMin + minutes, w.start, w.end))
}

/** Jarak melingkar dua jam dalam sehari (menit). */
const circular = (a: number, b: number) => {
  const d = Math.abs(a - b) % DAY_MIN
  return Math.min(d, DAY_MIN - d)
}

export type DefrostMove = { from: string; to: string | null }

/**
 * Untuk satu ruang: tiap defrost yang jatuh di jam bongkar dan jam pengganti terdekat. Syarat jam pengganti:
 * di kelipatan 30 menit, selesai ≥ 30 menit sebelum / mulai ≥ 30 menit sesudah jam bongkar, ≥ 3 jam dari defrost
 * lain di ruang yang sama (termasuk pengganti yang sudah dipilih), dan tidak menumpuk dengan defrost ruang lain
 * di gudang itu. Seri jarak: pilih jam yang lebih akhir. `to` null bila tidak ada jam yang memenuhi.
 */
export function defrostMoves(room: DefrostEntry[], otherRooms: DefrostEntry[] = []): DefrostMove[] {
  const sorted = [...room].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
  const clashing = sorted.filter((e) => clashesUnloading(toMinutes(e.startTime), e.minutes))
  const fixed = sorted.filter((e) => !clashing.includes(e)).map((e) => toMinutes(e.startTime))
  const others = otherRooms.map((e) => ({ s: toMinutes(e.startTime), e: toMinutes(e.startTime) + e.minutes }))

  return clashing.map((e) => {
    const orig = toMinutes(e.startTime)
    const ok = (c: number) =>
      !UNLOADING_WINDOWS.some((w) => overlaps(c, c + e.minutes, w.start - UNLOAD_BUFFER_MIN, w.end + UNLOAD_BUFFER_MIN))
      && fixed.every((f) => circular(c, f) >= DEFROST_MIN_GAP_MIN)
      && others.every((o) => !overlaps(c, c + e.minutes, o.s, o.e))
      && c + e.minutes <= DAY_MIN
    let best: number | null = null
    for (let c = 0; c < DAY_MIN; c += STEP_MIN) {
      if (!ok(c)) continue
      const d = circular(c, orig)
      const bd = best === null ? Infinity : circular(best, orig)
      if (d < bd || (d === bd && c > best!)) best = c
    }
    if (best !== null) fixed.push(best)
    return { from: minutesLabel(orig), to: best === null ? null : minutesLabel(best) }
  })
}

/** Jam defrost yang bentrok dengan jam bongkar ('09.30'), urut jam. */
export function clashTimes(room: Pick<DefrostEntry, 'startTime' | 'minutes'>[]): string[] {
  return room
    .map((e) => ({ m: toMinutes(e.startTime), min: e.minutes }))
    .filter((e) => clashesUnloading(e.m, e.min))
    .sort((a, b) => a.m - b.m)
    .map((e) => minutesLabel(e.m))
}
