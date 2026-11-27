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
  await page.goto('/')
  const advisor = page.getByRole('region', { name: 'Advisor: Aksi Teratas' })
  const cards = advisor.getByRole('listitem')
  expect(await cards.count()).toBeGreaterThan(0)
  expect(await cards.count()).toBeLessThanOrEqual(5)
  const mutasi = cards.filter({ hasText: 'dari Kejayan ke Surabaya' }).first()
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
