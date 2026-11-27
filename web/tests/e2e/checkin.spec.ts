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

/** Jumlah warna berbeda pada gambar pratinjau, dibaca lewat canvas di halaman. */
async function previewColours(page: Page, name: string) {
  return page.getByRole('img', { name }).evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.naturalWidth; c.height = img.naturalHeight
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    const set = new Set<number>()
    for (let i = 0; i < d.length; i += 4) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])
    return set.size
  })
}

async function pickDemo(page: Page, gudang: string) {
  const box = page.getByRole('region', { name: 'Coba kode ini' })
  await box.getByRole('button', { name: new RegExp(gudang) }).click()
}

test('kode demo SDA → DITERIMA dengan gate pass', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = window.fetch
    window.fetch = async (input, init) => {
      for (const field of ['photoTruck', 'photoDoc'] as const) {
        const f = init?.body instanceof FormData ? init.body.get(field) : null
        if (f instanceof Blob) {
          const head = Array.from(new Uint8Array(await f.slice(0, 4).arrayBuffer()))
          ;(window as unknown as Record<string, unknown>)[`__sent_${field}`] = { type: f.type, head }
        }
      }
      return orig(input, init)
    }
  })
  await page.goto('/checkin')
  await expect(page.getByRole('heading', { name: 'Portal Check-In Sopir' })).toBeVisible()
  await pickDemo(page, 'Sidoarjo')
  await expect(page.getByLabel('Gudang tujuan', { exact: true })).toHaveValue('SDA')
  await expect(page.getByLabel('Kode booking (No. Surat Jalan)', { exact: true })).toHaveValue(/^SJ-/)
  await expect(page.getByText('Sisa 1 slot')).toBeVisible()
  await fillDriver(page)
  await expect(page.getByLabel('Plat nomor', { exact: true })).toHaveValue('L 9123 AB')

  // pratinjau = gambar 3 nada (+ aksen bingkai), bukan foto asli
  await expect(page.getByText('Foto diubah jadi gambar 3 warna sebelum dikirim. Foto asli tidak keluar dari HP Anda.')).toBeVisible()
  expect(await previewColours(page, 'Pratinjau foto truk')).toBeLessThanOrEqual(4)

  // foto surat jalan (opsional) juga diubah dulu
  await page.getByLabel('Foto surat jalan (boleh dilewati)', { exact: true }).setInputFiles(TRUCK)
  await expect(page.getByRole('img', { name: 'Pratinjau foto surat jalan' })).toBeVisible()

  await page.getByRole('button', { name: 'Daftar sekarang' }).click()
  // berkas yang benar-benar dikirim: PNG hasil stilisasi, bukan JPEG asli
  // (Chromium tidak membuka body multipart ke Playwright, jadi dibaca dari FormData di halaman)
  for (const field of ['photoTruck', 'photoDoc']) {
    const sent = await page.evaluate((f) => (window as unknown as Record<string, { type: string; head: number[] } | undefined>)[`__sent_${f}`], field)
    expect(sent?.type, field).toBe('image/png')
    expect(sent?.head, field).toEqual([0x89, 0x50, 0x4e, 0x47]) // tanda tangan PNG, bukan FF D8 FF (JPEG)
  }

  await expect(page.getByRole('heading', { name: 'DITERIMA' })).toBeVisible()
  await expect(page.getByTestId('gate-pass')).toHaveText(/^GP-SDA-\d{6}-[12]$/)
  const wa = page.getByTestId('wa-bubble')
  await expect(wa).toContainText('DITERIMA')
  await expect(wa).toContainText('Kode Gate Pass: GP-SDA-')
  await expect(page.getByText('Pratinjau (WhatsApp tidak tersambung di demo)')).toBeVisible()

  // kembali ke isian: sisa kuota sudah dicek ulang (slot terakhir baru saja terpakai)
  await page.getByRole('button', { name: 'Lihat isian' }).click()
  await expect(page.getByText('Penuh (2/2) — pilih tanggal lain')).toBeVisible()
  await expect(page.getByText('Sisa 1 slot')).toHaveCount(0)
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

test('foto kamera > 5 MB diubah jadi gambar 3 warna yang kecil, bukan ditolak', async ({ page }, info) => {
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
  expect(await previewColours(page, 'Pratinjau foto truk')).toBeLessThanOrEqual(4)
})

test('foto yang tidak bisa dibaca browser → pesan ambil ulang, foto asli tidak dipakai', async ({ page }) => {
  await page.goto('/checkin')
  await page.getByLabel('Foto truk & plat nomor', { exact: true }).setInputFiles({
    name: 'IMG_0001.heic', mimeType: 'image/heic', buffer: Buffer.from('bukan gambar yang bisa dibaca'),
  })
  await expect(page.getByText('Format foto tidak didukung, ambil ulang dengan kamera.')).toBeVisible()
  await expect(page.getByText('Foto siap dikirim')).toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Pratinjau foto truk' })).toHaveCount(0)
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

test('foto mentah > 25 MB ditolak dengan pesan jelas, tanpa diproses', async ({ page }) => {
  await page.goto('/checkin')
  await page.getByLabel('Foto truk & plat nomor', { exact: true }).setInputFiles({
    name: 'besar.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(26 * 1024 * 1024, 1),
  })
  await expect(page.getByText('Foto terlalu besar (maks. 25 MB).')).toBeVisible()
  await expect(page.getByText('Foto siap dikirim')).toHaveCount(0)
})

test('istilah portal punya keterangan dan tombol "?" yang tetap di dalam layar', async ({ page }) => {
  await page.goto('/checkin')
  await expect(page.getByText('Nomor surat jalan dari pabrik, mis. SJ-PDN-24117.')).toBeVisible()
  const vw = page.viewportSize()!.width
  for (const name of ['Kode booking', 'Kuota truk']) {
    const btn = page.getByRole('button', { name: `Penjelasan: ${name}`, exact: true })
    await btn.scrollIntoViewIfNeeded()
    await btn.click()
    const panel = page.locator('[data-info-panel]')
    await expect(panel).toBeVisible()
    const box = (await panel.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(vw)
    await page.keyboard.press('Escape')
  }
})
