/**
 * Plat nomor kendaraan Indonesia: kode wilayah (1–2 huruf), 1–4 angka, 0–3 huruf akhiran.
 * Dipakai bersama oleh portal sopir (saat mengetik) dan layanan booking (server).
 */

/** Kode wilayah plat yang berlaku (Polri). Plat dinas/diplomatik tidak termasuk. */
export const PLATE_REGION_CODES: readonly string[] = [
  // Sumatra
  'BL', 'BB', 'BK', 'BA', 'BM', 'BP', 'BG', 'BN', 'BE', 'BD', 'BH',
  // Jawa
  'A', 'B', 'D', 'E', 'F', 'T', 'Z', 'G', 'H', 'K', 'R', 'AA', 'AB', 'AD', 'L', 'M', 'N', 'P', 'S', 'W', 'AE', 'AG',
  // Bali & Nusa Tenggara
  'DK', 'DR', 'EA', 'DH', 'EB', 'ED',
  // Kalimantan
  'KB', 'DA', 'KH', 'KT', 'KU',
  // Sulawesi
  'DB', 'DL', 'DM', 'DN', 'DD', 'DP', 'DW', 'DC', 'DT',
  // Maluku & Papua
  'DE', 'DG', 'PA', 'PB',
]
const REGION = new Set(PLATE_REGION_CODES)

/**
 * Rapikan saat mengetik: huruf besar, tanda baca jadi spasi, spasi di antara huruf dan angka, spasi tunggal.
 * Spasi di akhir dibiarkan (sopir sedang mengetik bagian berikutnya). 'n1234ab' → 'N 1234 AB'.
 */
export function formatPlateInput(raw: string): string {
  return raw.toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/([A-Z])(?=\d)/g, '$1 ')
    .replace(/(\d)(?=[A-Z])/g, '$1 ')
    .replace(/ {2,}/g, ' ')
    .replace(/^ /, '')
}

/** Bentuk baku untuk disimpan dan dibandingkan: ' l  1234 xy ' → 'L 1234 XY'. */
export const normalizePlate = (raw: string): string => formatPlateInput(raw).trim()

const SHAPE = /^([A-Z]{1,2}) (\d{1,4})(?: ([A-Z]{1,3}))?$/

/** Pesan salah untuk plat yang sudah dinormalisasi, atau null bila sah. */
export function plateError(raw: string): string | null {
  const p = normalizePlate(raw)
  if (!p) return 'Isi plat nomor.'
  const m = SHAPE.exec(p)
  if (!m) return 'Tulis plat seperti N 1234 AB: kode wilayah, 1–4 angka, lalu 0–3 huruf.'
  if (!REGION.has(m[1])) return `Kode wilayah ${m[1]} tidak dikenal. Contoh: L, N, W, AG.`
  if (/^0/.test(m[2])) return 'Angka plat tidak diawali 0.'
  return null
}

export const isValidPlate = (raw: string): boolean => plateError(raw) === null
