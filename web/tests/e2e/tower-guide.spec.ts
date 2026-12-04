import { expect, test } from '@playwright/test'
import { TOUR_SEEN_KEY, skipTour } from './helpers'

/** Tombol "?" yang tersisa di dasbor: hanya istilah yang tak punya padanan awam di judul. */
/** Tombol "?" tetap di kartu; label jenis di Saran tindakan menambah istilah menurut saran yang tampil. */
const INFO = ['Value at Risk', 'Nilai waspada', 'Akurasi stok', 'Lead time', 'Demurrage', 'Rak FEFO', 'Defrost', 'Lot', 'Log Gate-In']

test.beforeEach(async ({ page }, info) => {
  if (!info.title.startsWith('tur:')) await skipTour(page)
})

test('tur: muncul di kunjungan pertama, Lanjut, Esc menutup, tidak muncul lagi setelah muat ulang, tombol memutar ulang dari 1', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const pop = page.locator('.driver-popover')
  const progress = pop.locator('.driver-popover-progress-text')
  await expect(pop).toBeVisible({ timeout: 15_000 })
  await expect(progress).toHaveText('1 dari 6')
  await expect(page.getByRole('dialog', { name: 'Baca angka ini dulu' })).toBeVisible()
  await expect(page.locator('.driver-overlay')).toBeVisible()
  await expect(page.locator('[data-tour="ringkasan"]')).toHaveClass(/driver-active-element/)
  await expect(pop.getByRole('button', { name: 'Kembali' })).toBeHidden()
  await expect(pop.getByRole('button', { name: 'Lanjut' })).toBeFocused()

  await pop.getByRole('button', { name: 'Lanjut' }).click()
  await expect(progress).toHaveText('2 dari 6')
  await expect(page.locator('[data-tour="rak"]')).toHaveClass(/driver-active-element/)
  await expect(pop.getByRole('button', { name: 'Kembali' })).toBeVisible()
  await expect(pop.getByRole('button', { name: 'Lewati' })).toBeVisible()

  // ditutup di langkah tengah → dianggap sudah dilihat
  await page.keyboard.press('Escape')
  await expect(pop).toHaveCount(0)
  await expect(page.locator('.driver-overlay')).toHaveCount(0)
  expect(await page.evaluate((k) => localStorage.getItem(k), TOUR_SEEN_KEY)).toBe('1')

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Rak FEFO per gudang' })).toBeVisible()
  await page.waitForTimeout(4_000) // lewat jeda mulai otomatis (≈ 2–3 dtk)
  await expect(pop).toHaveCount(0)

  const btn = page.getByRole('button', { name: 'Cara membaca', exact: true })
  await btn.click()
  await expect(progress).toHaveText('1 dari 6')
  for (let i = 2; i <= 6; i++) {
    await pop.getByRole('button', { name: 'Lanjut' }).click()
    await expect(progress).toHaveText(`${i} dari 6`)
  }
  await pop.getByRole('button', { name: 'Kembali' }).click()
  await expect(progress).toHaveText('5 dari 6')
  await pop.getByRole('button', { name: 'Lanjut' }).click()
  await pop.getByRole('button', { name: 'Selesai' }).click()
  await expect(pop).toHaveCount(0)
  await expect(btn).toBeFocused()
  expect(errors).toEqual([])
})

test('tur: Lewati menutup dan langkah tanpa elemen dilewati', async ({ page }) => {
  await page.goto('/')
  const pop = page.locator('.driver-popover')
  await expect(pop).toBeVisible({ timeout: 15_000 })
  await pop.getByRole('button', { name: 'Lewati' }).click()
  await expect(pop).toHaveCount(0)

  // panel Advisor tidak ada (mis. data kosong / gagal): tur jalan dengan 5 langkah, tanpa error
  await page.locator('[data-tour="saran"]').evaluate((e) => e.removeAttribute('data-tour'))
  await page.getByRole('button', { name: 'Cara membaca', exact: true }).click()
  await expect(pop.locator('.driver-popover-progress-text')).toHaveText('1 dari 5')
})

test('istilah sulit punya tombol "?" yang bisa diakses, satu per istilah per area', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Log gate-in' })).toBeVisible()
  const all = page.getByRole('button', { name: /^Penjelasan: / })
  await expect(all.first()).toBeVisible()
  const saran = page.getByRole('region', { name: 'Saran tindakan' }).getByRole('button', { name: /^Penjelasan: / })
  await expect(saran.first()).toBeVisible()
  const saranNames = await saran.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  expect(new Set(saranNames).size).toBe(saranNames.length) // satu tombol per jenis
  await expect(all).toHaveCount(INFO.length + saranNames.length)
  for (const name of INFO) {
    // .first(): di luar Saran tindakan (Defrost juga ada sebagai label jenis saran, di bawah kartu suhu)
    const btn = page.getByRole('button', { name: `Penjelasan: ${name}`, exact: true }).first()
    await expect(btn).toBeVisible()
    await btn.click()
    const pop = page.getByRole('dialog').filter({ has: page.locator('p') }).last()
    await expect(btn).toHaveAttribute('aria-expanded', 'true')
    await expect(pop).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(btn).toHaveAttribute('aria-expanded', 'false')
  }
  // angka utama punya pembanding + arah baik-buruk
  await expect(page.locator('#var [data-context]').first()).toContainText('lebih rendah lebih baik')
  await expect(page.locator('#var')).toContainText(/target ≥ 98,0% · (tercapai|di bawah target)/)
  await expect(page.locator('#var')).toContainText(/batas wajar ≤ 2,0% · (dalam batas|melewati batas)/)
  await expect(page.locator('#lead-time [data-context]')).toContainText(/(lebih lambat dari target|lebih cepat dari target|sesuai target) · lebih rendah lebih baik/)
})

test('callout: Shift+Tab kembali ke pembukanya; baris "Tangani minggu ini" menyebut kata statusnya', async ({ page }) => {
  await page.goto('/')
  const week = page.getByRole('region', { name: 'Tangani minggu ini' })
  const row = week.getByRole('list', { name: 'Batch yang harus ditangani' }).locator('[data-open-batch]').first()
  await expect(row).toHaveAccessibleName(/, Kritis/)
  await row.click()
  const callout = page.getByTestId('batch-callout')
  await expect(callout).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(callout).toBeHidden()
  await expect(row).toBeFocused()

  // dari tombol "Lihat detail" (tombol pertama di callout) juga kembali ke balok pembuka
  const block = page.locator('[data-band="merah"]').first()
  await block.click()
  await expect(callout).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(callout.getByRole('button', { name: 'Lihat detail' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(callout).toBeHidden()
  await expect(block).toBeFocused()
})

test('callout ikut rak yang digulir mendatar dan tertutup bila baloknya keluar layar', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 900 })
  await page.goto('/')
  const row = page.locator('[data-testid^="fefo-"]:not([data-testid^="fefo-var"])').first()
  const block = row.locator('[data-batch]').first()
  const scroller = page.locator('#fefo .overflow-x-auto').first()
  await scroller.evaluate((el) => { el.scrollLeft = 0 })
  await block.click()
  const callout = page.getByTestId('batch-callout')
  await expect(callout).toBeVisible()
  const before = (await callout.boundingBox())!.x
  await scroller.evaluate((el) => { el.scrollLeft = 20 })
  await expect.poll(async () => (await callout.boundingBox())?.x ?? null).toBeLessThan(before - 10)
  await scroller.evaluate((el) => { el.scrollLeft = el.scrollWidth })
  await expect(callout).toBeHidden()
})
