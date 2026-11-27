import { addDays } from './dates'
import { BOOKING_HORIZON_DAYS } from './constants'

export type Alternative = { warehouseCode: string; date: string; slot: 1 | 2; kind: 'utama' | 'cadangan' }

export function findAlternatives(input: {
  warehouseCode: string
  date: string
  today: string
  occupied: Set<string> // "KJY|2026-12-02|1"
  distances: (a: string, b: string) => number
  warehouses: string[]
  /** Batas akhir tambahan untuk opsi utama (mis. jendela surat jalan rencana +3). Cadangan tidak terpengaruh. */
  utamaMaxDate?: string
}): Alternative[] {
  const { warehouseCode, date, today, occupied, distances, warehouses, utamaMaxDate } = input
  const maxDate = addDays(today, BOOKING_HORIZON_DAYS)
  const utamaMax = utamaMaxDate && utamaMaxDate < maxDate ? utamaMaxDate : maxDate
  const freeSlot = (w: string, d: string): 1 | 2 | null =>
    ([1, 2] as const).find((s) => !occupied.has(`${w}|${d}|${s}`)) ?? null

  const utama: Alternative[] = []
  for (let i = 1; i <= 3; i++) {
    const d = addDays(date, i)
    if (d > utamaMax) break
    const slot = freeSlot(warehouseCode, d)
    if (slot) utama.push({ warehouseCode, date: d, slot, kind: 'utama' })
  }

  let cadangan: Alternative | null = null
  if (date >= today && date <= maxDate) {
    const others = warehouses
      .filter((w) => w !== warehouseCode)
      .map((w, i) => ({ w, i, km: distances(warehouseCode, w) }))
      .sort((a, b) => a.km - b.km || a.i - b.i)
    for (const { w } of others) {
      const slot = freeSlot(w, date)
      if (slot) { cadangan = { warehouseCode: w, date, slot, kind: 'cadangan' }; break }
    }
  }

  return cadangan ? [...utama.slice(0, 2), cadangan] : utama.slice(0, 3)
}
