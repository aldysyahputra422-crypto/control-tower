import { expect, test } from '@playwright/test'
import path from 'node:path'

const TRUCK = path.join(__dirname, 'fixtures', 'truck.jpg')

test('klik kotak merah membuka detail batch dengan nilai Rp', async ({ page }) => {
  await page.goto('/')
  const fefo = page.getByRole('region', { name: 'Matriks FEFO per Gudang × Batch' })
  // legenda selalu terlihat: kata + aturan + tindakan
  const legend = fefo.getByRole('list', { name: 'Legenda status batch' })
  await expect(legend).toContainText('Kritis')
  await expect(legend).toContainText('1–30 hari')
  await expect(legend).toContainText('Mutasi/clearance')
  await expect(legend).toContainText('Blokir, jangan dikirim')

  const box = fefo.getByRole('button', { name: /, Kritis, Rp / }).first()
  const label = (await box.getAttribute('aria-label'))!
  const [, batchId, sku] = label.match(/^Batch (B-\d+), ([^,]+),/)!
  await expect(box).toContainText(/\d+\s*hr/)
  await box.click()

  const detail = page.getByRole('dialog', { name: sku })
  await expect(detail).toBeVisible()
  await expect(detail).toContainText(batchId)
  await expect(detail).toContainText('Kritis')
  await expect(detail).toContainText(/Nilai stok\s*Rp [\d.,]+( jt)?/)
  await expect(detail).toContainText(/Kedaluwarsa\s*\w+, \d{1,2} \w{3} \d{4}/)
  await expect(detail).toContainText(/\d+ karton/)
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await expect(box).toBeFocused()
})

test('advisor menampilkan saran mutasi KJY → SBY', async ({ page }) => {
  // Semua gudang: defisit Yoghurt Stroberi di Surabaya dibagi menurut FEFO lintas sumber —
  // batch Sidoarjo (sisa 3 hari) mendapatkannya lebih dulu, tanpa alokasi ganda.
  await page.goto('/')
  const all = page.getByRole('region', { name: 'Advisor: Aksi Teratas' }).getByRole('listitem')
  expect(await all.count()).toBeGreaterThan(0)
  expect(await all.count()).toBeLessThanOrEqual(5)
  const toSby = all.filter({ hasText: /Yoghurt Stroberi 200 ml .* ke Surabaya/ })
  const qty = (await toSby.allInnerTexts()).map((t) => Number(t.match(/Pindahkan (\d+) karton/)![1]))
  expect(qty.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(58)
  await expect(all.filter({ hasText: 'dari Sidoarjo ke Surabaya' })).toHaveCount(1)

  // Filter Kejayan: saran dari sudut gudang itu → mutasi Kejayan ke Surabaya
  await page.goto('/?gudang=KJY')
  const advisor = page.getByRole('region', { name: 'Advisor: Aksi Teratas' })
  const mutasi = advisor.getByRole('listitem').filter({ hasText: 'dari Kejayan ke Surabaya' }).first()
  await expect(mutasi).toContainText('Mutasi stok')
  await expect(mutasi).toContainText(/Potensi hemat\s*Rp [\d.,]+/)
  // filter ke Mojokerto → saran KJY hilang
  await page.goto('/?gudang=MJK')
  await expect(page.getByRole('region', { name: 'Advisor: Aksi Teratas' })).not.toContainText('dari Kejayan ke Surabaya')
})

test('zona frozen MJK berstatus Menyimpang', async ({ page }) => {
  await page.goto('/')
  const row = page.getByTestId('fefo-MJK')
  await expect(row.getByTestId('temp-frozen')).toContainText(/Frozen −?\d+,\d °C · Menyimpang/)
  await expect(row.getByTestId('temp-frozen')).toContainText('target ≤ −18 °C')
  await expect(row.getByTestId('temp-chilled')).toContainText(/Chilled \d+,\d °C · Normal/)
  await expect(row.getByTestId('temp-chilled')).toContainText('target 2–8 °C')
  // filter gudang: hanya satu baris
  await page.goto('/?gudang=SDA')
  await expect(page.getByTestId('fefo-SDA')).toBeVisible()
  await expect(page.getByTestId('fefo-MJK')).toHaveCount(0)
})

test('tombol "?" FEFO bisa dibuka keyboard dan ditutup Esc', async ({ page }) => {
  await page.goto('/')
  const btn = page.getByRole('button', { name: 'Penjelasan: Matriks FEFO' })
  await btn.focus()
  await page.keyboard.press('Enter')
  const pop = page.getByRole('dialog', { name: 'Apa itu FEFO?' })
  await expect(pop).toBeVisible()
  await expect(pop).toContainText('First Expired, First Out')
  await expect(btn).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(pop).toBeHidden()
  await expect(btn).toBeFocused()
  await expect(btn).toHaveAttribute('aria-expanded', 'false')
  // Spasi juga membuka
  await page.keyboard.press(' ')
  await expect(pop).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(pop).toBeHidden()
})

test('booking dari portal muncul di Log Gate-In dengan thumbnail, lalu bisa ditandai tiba', async ({ page }) => {
  const plate = 'L 7321 QA'
  await page.goto('/checkin')
  await page.getByRole('region', { name: 'Coba kode ini' }).getByRole('button', { name: /Sidoarjo/ }).click()
  await page.getByLabel('Nama sopir', { exact: true }).fill('Slamet Riyadi')
  await page.getByLabel('No. WhatsApp', { exact: true }).fill('081234566789')
  await page.getByLabel('Plat nomor', { exact: true }).fill(plate)
  await page.getByLabel('Foto truk & plat nomor', { exact: true }).setInputFiles(TRUCK)
  await expect(page.getByRole('img', { name: 'Pratinjau foto truk' })).toBeVisible()
  await page.getByRole('button', { name: 'Daftar sekarang' }).click()
  await expect(page.getByRole('heading', { name: 'DITERIMA' })).toBeVisible()

  await page.goto('/')
  const log = page.getByRole('region', { name: 'Log Gate-In' })
  await expect(log.getByRole('tab', { name: /Hari ini/ })).toHaveAttribute('aria-selected', 'true')
  const row = log.getByRole('row').filter({ hasText: plate })
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Sidoarjo')
  await expect(row).toContainText('0812****6789')
  await expect(row).toContainText('Terjadwal')
  await expect(row).toContainText('Pratinjau')

  // thumbnail → foto penuh, Esc menutup
  const thumb = row.getByRole('button', { name: `Lihat foto truk ${plate}` })
  const img = thumb.locator('img')
  await expect(img).toHaveAttribute('alt', `Foto truk ${plate}`)
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
  await thumb.click()
  const modal = page.getByRole('dialog', { name: new RegExp(`Foto truk ${plate}`) })
  await expect(modal).toBeVisible()
  await expect(modal.getByRole('img')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()

  // baris contoh dari seed tidak bisa diubah
  await expect(log.getByText('Data contoh – tidak bisa diubah').first()).toBeVisible()

  await row.getByRole('button', { name: 'Tandai tiba' }).click()
  await expect(row.getByTestId('booking-status')).toHaveText('Tiba')
  await expect(row.getByRole('button', { name: 'Tandai tiba' })).toHaveCount(0)
  await row.getByRole('button', { name: 'Selesai' }).click()
  await expect(row.getByTestId('booking-status')).toHaveText('Selesai')
})

test('matriks FEFO: satu tab stop per gudang, panah di dalam baris, tautan lewati ke Advisor', async ({ page }) => {
  await page.goto('/')
  const kjy = page.getByTestId('fefo-KJY').locator('[data-batch]')
  const sda = page.getByTestId('fefo-SDA').locator('[data-batch]')
  await expect(page.getByTestId('fefo-KJY').locator('[data-batch][tabindex="0"]')).toHaveCount(1)
  const n = await kjy.count()
  expect(n).toBeGreaterThan(20)

  await kjy.first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(kjy.nth(1)).toBeFocused()
  await expect(kjy.nth(1)).toHaveAttribute('tabindex', '0')
  await expect(kjy.first()).toHaveAttribute('tabindex', '-1')
  await page.keyboard.press('End')
  await expect(kjy.nth(n - 1)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(kjy.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  const down = await page.evaluate(() => document.activeElement?.getAttribute('data-batch'))
  expect(down).not.toBe(await kjy.first().getAttribute('data-batch'))
  expect(await kjy.evaluateAll((els, id) => els.some((e) => e.getAttribute('data-batch') === id), down)).toBe(true)
  await page.keyboard.press('ArrowUp')
  await expect(kjy.first()).toBeFocused()

  // Tab keluar dari baris Kejayan langsung ke kotak pertama Sidoarjo
  await page.keyboard.press('Tab')
  await expect(sda.first()).toBeFocused()

  // tautan lewati: muncul saat difokus, memindahkan fokus ke Advisor
  await page.getByRole('button', { name: 'Penjelasan: Matriks FEFO' }).focus()
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Lewati ke Advisor' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('#advisor')).toBeFocused()
})
