import { expect, test } from '@playwright/test'

/** Semua tombol "?" yang wajib ada (§10.5): tiap judul panel dan tiap KPI. */
const INFO = [
  'Value at Risk', 'Nilai waspada', 'Akurasi stok', 'Rusak/retur', 'Lead time', '5 rute paling lambat', 'Truk hari ini',
  'Demurrage', 'Matriks FEFO', 'Suhu', 'Tangani minggu ini', 'Advisor', 'Log Gate-In',
]

test('"Cara membaca" terbuka di kunjungan pertama, bisa ditutup, tetap tertutup setelah muat ulang, dibuka lagi dari tombol atas', async ({ page }) => {
  await page.goto('/')
  const guide = page.getByRole('region', { name: 'Cara membaca dasbor ini' })
  await expect(guide).toBeVisible()
  await expect(guide.getByRole('listitem')).toHaveCount(5)
  for (const w of ['Expired', 'Kritis', 'Waspada', 'Aman', 'Normal', 'Menyimpang']) await expect(guide).toContainText(w)
  await expect(guide.getByRole('link', { name: 'Portal sopir' })).toHaveAttribute('href', '/checkin')

  await guide.getByRole('button', { name: 'Tutup panduan' }).click()
  await expect(guide).toBeHidden()
  const toggle = page.getByRole('button', { name: 'Cara membaca', exact: true })
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Matriks FEFO per gudang' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Cara membaca dasbor ini' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Cara membaca', exact: true }).click()
  await expect(guide).toBeVisible()
  await expect(guide.getByRole('heading', { name: 'Cara membaca dasbor ini' })).toBeFocused()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Cara membaca dasbor ini' })).toBeVisible()
})

test('tiap judul panel dan tiap KPI punya tombol "?" yang bisa diakses', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Log gate-in' })).toBeVisible()
  const all = page.getByRole('button', { name: /^Penjelasan: / })
  await expect(all).toHaveCount(INFO.length)
  for (const name of INFO) {
    const btn = page.getByRole('button', { name: `Penjelasan: ${name}`, exact: true })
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
