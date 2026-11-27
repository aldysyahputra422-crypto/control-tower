export type FefoStatus = 'hijau' | 'kuning' | 'merah' | 'hitam'

const DAY_MS = 86_400_000
const dayNum = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, day) / DAY_MS
}

/** Sisa umur simpan = expiry − today (hari). Rusak selalu hitam. */
export function fefoStatus(expiry: string, today: string, damaged: boolean): FefoStatus {
  if (damaged) return 'hitam'
  const left = dayNum(expiry) - dayNum(today)
  if (left <= 0) return 'hitam'
  if (left <= 30) return 'merah'
  if (left <= 90) return 'kuning'
  return 'hijau'
}

export type FefoBatch = { expiry: string; qty: number; unitCost: number; damaged: boolean }

/** var = Σ qty×harga untuk merah+hitam; waspada = sama untuk kuning. */
export function valueAtRisk(batches: FefoBatch[], today: string): { var: number; waspada: number } {
  let v = 0
  let w = 0
  for (const b of batches) {
    const s = fefoStatus(b.expiry, today, b.damaged)
    const val = b.qty * b.unitCost
    if (s === 'merah' || s === 'hitam') v += val
    else if (s === 'kuning') w += val
  }
  return { var: v, waspada: w }
}
