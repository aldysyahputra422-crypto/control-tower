/** Format angka Indonesia untuk dasbor: koma desimal, titik ribuan, satuan singkat. */

const MINUS = '−'
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** 1 desimal koma, tanpa ",0" di belakang. */
function dec1(x: number): string {
  const r = Math.round(x * 10) / 10
  return (Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)).replace('.', ',')
}

function thousands(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

export type RupiahParts = { sign: '' | typeof MINUS; prefix: 'Rp'; value: string; unit: '' | 'jt' | 'M' }

/** 412.800.000 → { prefix 'Rp', value '412,8', unit 'jt' }; < 1 jt ditulis lengkap. */
export function rupiahParts(n: number): RupiahParts {
  const sign = n < 0 ? MINUS : ''
  const a = Math.abs(n)
  // bulatkan dulu ke 0,1 jt agar 999,96 jt naik menjadi 1 M
  const jt = Math.round(a / 100_000) / 10
  if (jt >= 1000) return { sign, prefix: 'Rp', value: dec1(jt / 1000), unit: 'M' }
  if (a >= 1_000_000) return { sign, prefix: 'Rp', value: dec1(jt), unit: 'jt' }
  return { sign, prefix: 'Rp', value: thousands(a), unit: '' }
}

/** 'Rp 412,8 jt', 'Rp 1,5 jt', 'Rp 750.000', 'Rp 1,2 M'. */
export function formatRupiah(n: number): string {
  const p = rupiahParts(n)
  return `${p.sign}${p.prefix} ${p.value}${p.unit ? ` ${p.unit}` : ''}`
}

/** 0,9734 → '97,3%'; signed → '+38%' / '−5,1%'. */
export function formatPct(ratio: number, opts: { signed?: boolean; digits?: 0 | 1 } = {}): string {
  const v = ratio * 100
  const body = opts.digits === 0 ? Math.round(Math.abs(v)).toString() : dec1(Math.abs(v))
  const sign = v < 0 && body !== '0' ? MINUS : opts.signed && body !== '0' ? '+' : ''
  return `${sign}${body}%`
}

/** Selisih poin persentase: 0,004 → '+0,4 poin'. */
export function formatPoints(delta: number): string {
  const body = dec1(Math.abs(delta * 100))
  const sign = body === '0' ? '' : delta < 0 ? MINUS : '+'
  return `${sign}${body} poin`
}

/** 3,14 → '3,1 jam'. */
export function formatHours(h: number): string {
  return `${dec1(h)} jam`
}

/** Angka 1 desimal koma tanpa satuan. */
export function formatDecimal(x: number): string {
  return dec1(x)
}

/** '2026-11-27' → '27 Nov'. */
export function formatDateShort(d: string): string {
  const [, m, day] = d.split('-').map(Number)
  return `${day} ${BULAN[m - 1]}`
}
