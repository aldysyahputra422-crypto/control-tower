import { TOUR_SEEN_KEY } from '@/lib/tour-steps'

/**
 * Tanda "tur sudah dilihat" di localStorage. Penyimpanan bisa tidak ada / melempar (mode privat,
 * situs diblokir): dianggap sudah dilihat, supaya tur tidak muncul di tiap kunjungan. Tombol tetap memutarnya.
 */
export function tourSeen(): boolean {
  try {
    return window.localStorage.getItem(TOUR_SEEN_KEY) !== null
  } catch {
    return true
  }
}

export function markTourSeen(): void {
  try {
    window.localStorage.setItem(TOUR_SEEN_KEY, '1')
  } catch {
    /* penyimpanan diblokir: abaikan */
  }
}
