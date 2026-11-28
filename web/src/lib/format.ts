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

/** Tepat `d` desimal, koma. */
function fixed(x: number, d: number): string {
  return x.toFixed(d).replace('.', ',')
}

/**
 * Satu format Rupiah di seluruh dasbor: juta selalu 1 desimal ('Rp 840,3 jt', 'Rp 3,0 jt'),
 * miliar selalu 2 desimal ('Rp 1,20 M'); < 1 jt ditulis lengkap ('Rp 750.000').
 */
export function rupiahParts(n: number): RupiahParts {
  const sign = n < 0 ? MINUS : ''
  const a = Math.abs(n)
  // bulatkan dulu ke 0,1 jt agar 999,96 jt naik menjadi 1,00 M
  const jt = Math.round(a / 100_000) / 10
  if (jt >= 1000) return { sign, prefix: 'Rp', value: fixed(Math.round(a / 10_000_000) / 100, 2), unit: 'M' }
  if (a >= 1_000_000) return { sign, prefix: 'Rp', value: fixed(jt, 1), unit: 'jt' }
  return { sign, prefix: 'Rp', value: thousands(a), unit: '' }
}

/** 'Rp 412,8 jt', 'Rp 1,5 jt', 'Rp 750.000', 'Rp 1,24 M'. */
export function formatRupiah(n: number): string {
  const p = rupiahParts(n)
  return `${p.sign}${p.prefix} ${p.value}${p.unit ? ` ${p.unit}` : ''}`
}

/** Satu format persen, selalu 1 desimal: 0,9734 → '97,3%', 0,01 → '1,0%'; signed → '+38,0%' / '−5,1%'. */
export function formatPct(ratio: number, opts: { signed?: boolean } = {}): string {
  const v = ratio * 100
  const body = fixed(Math.round(Math.abs(v) * 10) / 10, 1)
  const zero = body === '0,0'
  const sign = v < 0 && !zero ? MINUS : opts.signed && !zero ? '+' : ''
  return `${sign}${body}%`
}

/** Selisih poin persentase, 1 desimal: 0,004 → '+0,4 poin'. */
export function formatPoints(delta: number): string {
  const body = fixed(Math.round(Math.abs(delta * 100) * 10) / 10, 1)
  const sign = body === '0,0' ? '' : delta < 0 ? MINUS : '+'
  return `${sign}${body} poin`
}

/** Angka tetap 1 desimal koma (jam di tabel, grafik, KPI): 2 → '2,0', 3,14 → '3,1'. Bukan untuk Rp atau %. */
export function formatDecimal1(x: number): string {
  return fixed(Math.round(x * 10) / 10, 1)
}

/** Jam tetap 1 desimal: 3,14 → '3,1 jam', 2 → '2,0 jam'. */
export function formatHours(h: number): string {
  return `${formatDecimal1(h)} jam`
}

/** Angka 1 desimal koma tanpa ",0" di belakang (teks bebas); tabel/grafik memakai formatDecimal1. */
export function formatDecimal(x: number): string {
  return dec1(x)
}

/** '2026-11-27' → '27 Nov'. */
export function formatDateShort(d: string): string {
  const [, m, day] = d.split('-').map(Number)
  return `${day} ${BULAN[m - 1]}`
}

/** Selisih vs target dalam kata: 1,084 → '108,4% lebih lambat', −0,072 → '7,2% lebih cepat', 0 → 'sesuai target'. */
export function formatDelay(ratio: number): string {
  const body = formatPct(Math.abs(ratio))
  if (body === '0,0%') return 'sesuai target'
  return `${body} ${ratio > 0 ? 'lebih lambat' : 'lebih cepat'}`
}
