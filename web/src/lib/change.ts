import { formatDecimal } from './format'

export type ChangeBadge = { text: string; direction: 'up' | 'down' | 'flat'; tone: 'good' | 'bad' | 'neutral' }

/**
 * Badge perubahan vs periode sebelumnya.
 * mode 'points' untuk rasio (selisih poin persentase), 'relative' untuk nilai absolut (% perubahan).
 * better: arah yang dianggap membaik; 'none' = selalu netral.
 */
export function changeBadge(
  cur: number, prev: number | null,
  opts: { mode: 'points' | 'relative'; better: 'up' | 'down' | 'none' },
): ChangeBadge | null {
  if (prev === null) return null
  let delta: number
  if (opts.mode === 'points') delta = (cur - prev) * 100
  else {
    if (prev === 0) return null
    delta = (cur / prev - 1) * 100
  }
  const text = formatDecimal(Math.abs(delta))
  if (text === '0') return { text: 'tetap', direction: 'flat', tone: 'neutral' }
  const direction = delta > 0 ? 'up' : 'down'
  const tone = opts.better === 'none' ? 'neutral' : direction === opts.better ? 'good' : 'bad'
  return { text: opts.mode === 'points' ? `${text} poin` : `${text}%`, direction, tone }
}
