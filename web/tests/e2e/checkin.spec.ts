import { expect, test, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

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
  // isian sopir & surat jalan tetap ada
  await expect(page.getByLabel('Nama sopir', { exact: true })).toHaveValue('Slamet Riyadi')
  await expect(page.getByLabel('Kode booking (No. Surat Jalan)', { exact: true })).toHaveValue(/^SJ-/)
  const newDate = await date.inputValue()
  await expect(page.getByRole('status').filter({ hasText: 'Jadwal diganti ke' })).toContainText('Tekan Daftar sekarang.')

  // daftar ulang dengan surat jalan yang sama → diterima untuk tanggal baru
  await page.getByRole('button', { name: 'Daftar sekarang' }).click()
  await expect(page.getByRole('heading', { name: 'DITERIMA' })).toBeVisible()
  const [y, m, d] = newDate.split('-')
  await expect(page.getByTestId('gate-pass')).toHaveText(new RegExp(`^GP-KJY-${d}${m}${y.slice(2)}-[12]$`))
})

test('alternatif cadangan (gudang lain) → kode booking dikosongkan', async ({ page }) => {
  await page.goto('/checkin')
  await pickDemo(page, 'Kejayan')
  await fillDriver(page, 'N 7001 CD')
  await page.getByRole('button', { name: 'Daftar sekarang' }).click()
  await expect(page.getByRole('heading', { name: /PENUH/ })).toBeVisible()

  const cadangan = page.getByRole('list', { name: 'Slot yang masih kosong' })
    .getByRole('button').filter({ hasText: 'perlu konfirmasi admin logistik' })
  await expect(cadangan).toHaveCount(1)
  const gudang = (await cadangan.innerText()).match(/Gudang (\w+)/)![1]
  await cadangan.click()

  const code = page.getByLabel('Kode booking (No. Surat Jalan)', { exact: true })
  await expect(code).toHaveValue('')
  await expect(code).toBeFocused()
  await expect(page.getByText('Gudang lain butuh surat jalan baru dari admin logistik.')).toBeVisible()
  await expect(page.getByLabel('Gudang tujuan', { exact: true }).locator('option:checked')).toContainText(gudang)
})

test('foto kamera > 5 MB dikompres dulu, bukan ditolak', async ({ page }, info) => {
  const big = info.outputPath('besar.jpg')
  const w = 3000, h = 3000
  const noise = Buffer.alloc(w * h * 3)
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761 >>> 13) & 0xff
  await sharp(noise, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 100 }).toFile(big)
  expect(fs.statSync(big).size).toBeGreaterThan(5 * 1024 * 1024)

  await page.goto('/checkin')
  await page.getByLabel('Foto truk & plat nomor', { exact: true }).setInputFiles(big)
  await expect(page.getByText('Foto siap dikirim')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Ukuran foto maksimal 5 MB.')).toHaveCount(0)
  const size = await page.getByText(/ketuk untuk ganti/).innerText()
  expect(size).not.toMatch(/^([5-9]|\d\d),?\d* MB/)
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
