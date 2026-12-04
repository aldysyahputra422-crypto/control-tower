/** Aturan tampilan kartu "Suhu 24 jam" (tanpa React; diuji unit). */
import { CHILLED_MAX_C, CHILLED_MIN_C, FROZEN_MAX_C } from '@/lib/domain/constants'
import { zoneInRange } from '@/lib/domain/kpi'
import { ZONE_LABEL, formatCelsius, type ZoneName } from '@/lib/tower-view'

/** Jarak bacaan sensor (menit); celah lebih panjang dari 2× ini memutus garis. */
export const READING_STEP_MIN = 10
const HOUR = 3_600_000
const WIB_OFFSET = 7 * HOUR

/** Rentang sumbu Y bawaan per ruang; sama untuk semua gudang agar grafik bisa dibandingkan. */
const BASE_DOMAIN: Record<ZoneName, [number, number]> = { chilled: [0, 10], frozen: [-24, -14] }

/** Batas target yang digambar sebagai garis putus-putus (chilled dua sisi, frozen satu sisi). */
export const TARGET_LINES: Record<ZoneName, number[]> = { chilled: [CHILLED_MAX_C, CHILLED_MIN_C], frozen: [FROZEN_MAX_C] }

/** Pita target [bawah, atas] dalam °C; frozen terbuka ke bawah (sampai batas sumbu). */
export function targetBand(zone: ZoneName, domain: [number, number]): [number, number] {
  return zone === 'chilled' ? [CHILLED_MIN_C, CHILLED_MAX_C] : [domain[0], FROZEN_MAX_C]
}

/** Sumbu Y per ruang: rentang bawaan, dilebarkan ke bilangan bulat bila ada bacaan di luarnya. */
export function zoneDomain(zone: ZoneName, values: number[]): [number, number] {
  const [a, b] = BASE_DOMAIN[zone]
  if (values.length === 0) return [a, b]
  return [Math.min(a, Math.floor(Math.min(...values))), Math.max(b, Math.ceil(Math.max(...values)))]
}

/** Tick sumbu X tiap 6 jam (00.00, 06.00, 12.00, 18.00 WIB) di dalam (from, to]. */
export function sixHourTicks(fromMs: number, toMs: number): { ms: number; label: string }[] {
  const out: { ms: number; label: string }[] = []
  const first = Math.ceil((fromMs + WIB_OFFSET) / (6 * HOUR)) * 6 * HOUR - WIB_OFFSET
  for (let t = first; t <= toMs; t += 6 * HOUR) {
    if (t <= fromMs) continue
    const h = new Date(t + WIB_OFFSET).getUTCHours()
    out.push({ ms: t, label: `${String(h).padStart(2, '0')}.00` })
  }
  return out
}

/** Jam WIB 'HH.MM' dari ISO. */
export function clockWIB(iso: string): string {
  const d = new Date(Date.parse(iso) + WIB_OFFSET)
  return `${String(d.getUTCHours()).padStart(2, '0')}.${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** Menit di luar target (jumlah bacaan di luar target × 10 menit). */
export function excursionMinutes(zone: ZoneName, readings: { c: number }[]): number {
  return readings.filter((r) => !zoneInRange(zone, r.c)).length * READING_STEP_MIN
}

/**
 * Kata di kepala grafik: status 24 jam (aturan ≥ 30 menit berturut-turut) ditambah lonjakan pendek yang tidak
 * mencapai aturan itu, supaya titik merah di grafik tidak berdampingan dengan "Normal" polos.
 */
export function roomHeadline(status: string, normalWord: string, zone: ZoneName, readings: { c: number }[]): string {
  if (status !== normalWord) return status
  const m = excursionMinutes(zone, readings)
  return m ? `${normalWord} · sempat ${m} menit di luar target` : status
}

/** 'Defrost 09.30 bentrok dengan jam bongkar' / 'Defrost 09.30 dan 14.00 bentrok dengan jam bongkar'; null bila tidak ada. */
export function clashNote(times: string[]): string | null {
  if (times.length === 0) return null
  const list = times.length === 1 ? times[0] : `${times.slice(0, -1).join(', ')} dan ${times.at(-1)}`
  return `Defrost ${list} bentrok dengan jam bongkar`
}

type Pt = { ts: string; c: number }

/**
 * Garis suhu sebagai path SVG (x 0–1000, y px) + potongan di luar target. Celah data > 20 menit memutus garis.
 * Potongan merah: tiap ruas yang salah satu ujungnya di luar target.
 */
export function linePaths(
  zone: ZoneName, readings: Pt[], fromMs: number, toMs: number, y: (c: number) => number,
): { line: string; out: string } {
  const span = toMs - fromMs
  const x = (ms: number) => Math.round(((ms - fromMs) / span) * 10000) / 10
  const gap = 2 * READING_STEP_MIN * 60_000
  let line = ''
  let out = ''
  let prev: { ms: number; c: number } | null = null
  for (const r of readings) {
    const ms = Date.parse(r.ts)
    const p = `${x(ms)} ${Math.round(y(r.c) * 10) / 10}`
    const joined = prev !== null && ms - prev.ms <= gap
    line += `${joined ? 'L' : 'M'}${p}`
    if (joined && (!zoneInRange(zone, r.c) || !zoneInRange(zone, prev!.c))) {
      out += `M${x(prev!.ms)} ${Math.round(y(prev!.c) * 10) / 10}L${p}`
    } else if (!joined && !zoneInRange(zone, r.c)) {
      // titik tunggal di luar target: ruas pendek agar tetap terlihat
      out += `M${x(ms) - 1} ${Math.round(y(r.c) * 10) / 10}L${x(ms) + 1} ${Math.round(y(r.c) * 10) / 10}`
    }
    prev = { ms, c: r.c }
  }
  return { line, out }
}

/** Ringkasan pembaca layar per grafik: rentang, kini, menit di luar target, jam defrost, bentrokan. */
export function chartSummary(args: {
  warehouseName: string; zone: ZoneName; readings: { c: number }[]; currentC: number | null
  defrostTimes: string[]; clashTimes: string[]; status: string
}): string {
  const { warehouseName, zone, readings, currentC, defrostTimes, clashTimes, status } = args
  const parts = [`${warehouseName}, ruang ${ZONE_LABEL[zone].toLowerCase()}, 24 jam terakhir.`]
  if (readings.length) {
    const cs = readings.map((r) => r.c)
    parts.push(`Terendah ${formatCelsius(Math.min(...cs))}, tertinggi ${formatCelsius(Math.max(...cs))}, kini ${formatCelsius(currentC)} (${status}).`)
    const m = excursionMinutes(zone, readings)
    parts.push(m ? `Di luar target ${m} menit.` : 'Selalu di dalam target.')
  } else {
    parts.push('Belum ada bacaan.')
  }
  if (defrostTimes.length) parts.push(`Defrost pukul ${defrostTimes.join(', ')}.`)
  const note = clashNote(clashTimes)
  if (note) parts.push(`${note}.`)
  return parts.join(' ')
}
