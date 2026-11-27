import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'

const TRUCK = path.join(__dirname, 'fixtures', 'truck.jpg')

async function fillDriver(page: Page, plate = 'l 9123 ab') {
  await page.getByLabel('Nama sopir', { exact: true }).fill('Slamet Riyadi')
  await page.getByLabel('No. WhatsApp', { exact: true }).fill('081234566789')
  await page.getByLabel('Plat nomor', { exact: true }).fill(plate)
  await page.getByLabel('Foto truk & plat nomor', { exact: true }).setInputFiles(TRUCK)
  await expect(page.getByRole('img', { name: 'Pratinjau foto truk' })).toBeVisible()
}

async function pickDemo(page: Page, gudang: string) {
  const box = page.getByRole('region', { name: 'Coba kode ini' })
  await box.getByRole('button', { name: new RegExp(gudang) }).click()
}

test('kode demo SDA → DITERIMA dengan gate pass', async ({ page }) => {
  await page.goto('/checkin')
  await expect(page.getByRole('heading', { name: 'Portal Check-In Sopir' })).toBeVisible()
  await pickDemo(page, 'Sidoarjo')
  await expect(page.getByLabel('Gudang tujuan', { exact: true })).toHaveValue('SDA')
  await expect(page.getByLabel('Kode booking (No. Surat Jalan)', { exact: true })).toHaveValue(/^SJ-/)
  await expect(page.getByText('Sisa 1 slot')).toBeVisible()
  await fillDriver(page)
  await expect(page.getByLabel('Plat nomor', { exact: true })).toHaveValue('L 9123 AB')

  await page.getByRole('button', { name: 'Daftar sekarang' }).click()

  await expect(page.getByRole('heading', { name: 'DITERIMA' })).toBeVisible()
  await expect(page.getByTestId('gate-pass')).toHaveText(/^GP-SDA-\d{6}-[12]$/)
  const wa = page.getByTestId('wa-bubble')
  await expect(wa).toContainText('DITERIMA')
  await expect(wa).toContainText('Kode Gate Pass: GP-SDA-')
  await expect(page.getByText('Pratinjau (WhatsApp tidak tersambung di demo)')).toBeVisible()
})

test('kode demo KJY → DITOLAK + alternatif bisa diketuk', async ({ page }) => {
  await page.goto('/checkin')
  await pickDemo(page, 'Kejayan')
  await expect(page.getByText('Penuh (2/2) — pilih tanggal lain')).toBeVisible()
  const dateBefore = await page.getByLabel('Tanggal datang', { exact: true }).inputValue()
  await fillDriver(page, 'N 8456 KJ')

  await page.getByRole('button', { name: 'Daftar sekarang' }).click()

  await expect(page.getByRole('heading', { name: /PENUH/ })).toBeVisible()
  await expect(page.getByTestId('wa-bubble')).toContainText('PENUH (2/2)')
  const alts = page.getByRole('list', { name: 'Slot yang masih kosong' }).getByRole('button')
  expect(await alts.count()).toBeGreaterThanOrEqual(2)
  await alts.first().click()

  const date = page.getByLabel('Tanggal datang', { exact: true })
  await expect(date).toBeVisible()
  await expect(date).not.toHaveValue(dateBefore)
  await expect(page.getByLabel('Gudang tujuan', { exact: true })).toHaveValue('KJY')
  // isian sopir tetap ada
  await expect(page.getByLabel('Nama sopir', { exact: true })).toHaveValue('Slamet Riyadi')
})

test('kode salah → pesan di bawah field kode', async ({ page }) => {
  await page.goto('/checkin')
  await pickDemo(page, 'Sidoarjo')
  await page.getByLabel('Kode booking (No. Surat Jalan)', { exact: true }).fill('SJ-XXX-00000')
  await fillDriver(page)

  await page.getByRole('button', { name: 'Daftar sekarang' }).click()

  const code = page.getByLabel('Kode booking (No. Surat Jalan)', { exact: true })
  await expect(code).toHaveAttribute('aria-invalid', 'true')
  const errId = await code.getAttribute('aria-describedby')
  expect(errId).toBeTruthy()
  await expect(page.locator(`[id="${errId!.split(' ')[0]}"]`)).toHaveText('Kode booking tidak ditemukan.')
  await expect(page.getByRole('heading', { name: 'DITERIMA' })).toHaveCount(0)
})
