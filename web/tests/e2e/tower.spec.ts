import { expect, test } from '@playwright/test'

test('halaman utama memuat semua kartu tanpa error konsol', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Gudang Dingin Jawa Timur')
  for (const name of ['Value at Risk', 'Lead Time Pabrik → Gudang', '5 Rute Paling Lambat', 'Truk Hari Ini', 'Hemat Demurrage',
    'Matriks FEFO per Gudang × Batch', 'Advisor: Aksi Teratas', 'Log Gate-In']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await expect(page.getByTestId('kpi-var')).toContainText('Rp')
  await expect(page.getByText('Asumsi Rp 750.000/truk/malam')).toBeVisible()
  await expect(page.getByRole('img', { name: /^Lead time harian/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /Rute paling lambat/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Baca studi kasus (2 menit)' })).toHaveAttribute('href', '/studi-kasus')
  await expect(page.getByRole('link', { name: 'Coba portal sopir' })).toHaveAttribute('href', '/checkin')
  await expect(page.getByTestId('truk-KJY')).toContainText('2/2')
  expect(errors).toEqual([])
})

test('ganti filter ke Sidoarjo memperbarui URL dan nilai Akurasi', async ({ page }) => {
  await page.goto('/')
  const akurasi = page.getByTestId('kpi-akurasi')
  const before = await akurasi.textContent()
  await page.getByLabel('Gudang', { exact: true }).selectOption('SDA')
  await expect(page).toHaveURL(/\?gudang=SDA$/)
  await expect(akurasi).not.toHaveText(before!)
  await expect(page.getByLabel('Gudang', { exact: true })).toHaveValue('SDA')

  await page.getByRole('link', { name: '7 hari' }).click()
  await expect(page).toHaveURL(/\?gudang=SDA&rentang=7$/)
  await expect(page.getByRole('link', { name: '7 hari' })).toHaveAttribute('aria-current', 'true')
})

test('filter tidak sah jatuh ke default', async ({ page }) => {
  await page.goto('/?gudang=XYZ&rentang=99')
  await expect(page.getByLabel('Gudang', { exact: true })).toHaveValue('ALL')
  await expect(page.getByRole('link', { name: '30 hari' })).toHaveAttribute('aria-current', 'true')
})
