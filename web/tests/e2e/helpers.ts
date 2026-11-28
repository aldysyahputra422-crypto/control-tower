import type { Page } from '@playwright/test'
import { TOUR_SEEN_KEY } from '../../src/lib/tour-steps'

/** Pengujian yang tidak menguji tur: tandai tur sudah dilihat sebelum halaman dimuat (overlay tidak menghalangi). */
export async function skipTour(page: Page) {
  await page.addInitScript((k) => {
    try { localStorage.setItem(k, '1') } catch { /* diblokir */ }
  }, TOUR_SEEN_KEY)
}

export { TOUR_SEEN_KEY }
