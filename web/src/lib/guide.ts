/**
 * Status panel "Cara membaca dasbor ini" di localStorage (§10.5). Tanpa React, aman di server.
 * Penyimpanan bisa tidak ada / melempar (mode privat, situs diblokir) → panel dianggap terbuka, tidak pernah error.
 */
export const GUIDE_KEY = 'ct.guide.v1'

type ReadStore = Pick<Storage, 'getItem'>
type WriteStore = Pick<Storage, 'setItem' | 'removeItem'>

/** true = panel terbuka (kunjungan pertama, atau penyimpanan tidak bisa dibaca). */
export function readGuideOpen(store: ReadStore | null | undefined): boolean {
  try {
    return store?.getItem(GUIDE_KEY) !== 'closed'
  } catch {
    return true
  }
}

/** Simpan pilihan; gagal diam-diam (panel tetap bekerja di sesi ini). */
export function writeGuideOpen(store: WriteStore | null | undefined, open: boolean): void {
  try {
    if (open) store?.removeItem(GUIDE_KEY)
    else store?.setItem(GUIDE_KEY, 'closed')
  } catch {
    /* penyimpanan diblokir: abaikan */
  }
}

/** id elemen <style> sementara yang menyembunyikan panel sebelum hidrasi (lihat GUIDE_BOOT). */
export const GUIDE_HIDE_STYLE_ID = 'ct-guide-hide'

/** Skrip kecil sebelum hidrasi: bila panel pernah ditutup, sembunyikan lewat CSS agar tidak berkedip. */
export const GUIDE_BOOT = `try{if(localStorage.getItem(${JSON.stringify(GUIDE_KEY)})==='closed'){var s=document.createElement('style');s.id=${JSON.stringify(GUIDE_HIDE_STYLE_ID)};s.textContent='#cara-membaca{display:none}';document.head.appendChild(s)}}catch(e){}`
