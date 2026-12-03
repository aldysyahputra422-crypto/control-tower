import { expect, test } from '@playwright/test'
import { skipTour } from './helpers'

test.beforeEach(({ page }) => skipTour(page))

test('halaman utama memuat semua kartu tanpa error konsol', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Gudang Dingin Jawa Timur')
  for (const name of ['Value at Risk', 'Lead time pabrik → gudang', '5 rute paling lambat', 'Truk hari ini', 'Demurrage yang dihindari',
    'Rak FEFO per gudang', 'Tangani minggu ini', 'Saran tindakan', 'Log gate-in']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await expect(page.getByTestId('kpi-var')).toContainText('Rp')
  await expect(page.getByText('Asumsi Rp 750.000/truk/malam')).toBeVisible()
  await expect(page.getByRole('img', { name: /^Lead time harian/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /Rute paling lambat/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Baca studi kasus (2 menit)' })).toHaveAttribute('href', '/studi-kasus')
  await expect(page.getByRole('link', { name: 'Coba portal sopir' })).toHaveAttribute('href', '/checkin')
  await expect(page.getByRole('link', { name: 'Live demo' })).toHaveAttribute('href', 'https://control-tower-gudang-dingin.netlify.app')
  await expect(page.getByRole('link', { name: 'GitHub', exact: true })).toHaveAttribute('href', 'https://github.com/aldysyahputra422-crypto/control-tower')
  await expect(page.getByTestId('truk-KJY')).toContainText('Penuh 2/2')
  // rail berlabel (§10.5): setiap tautan punya teks terlihat
  const rail = page.getByRole('navigation', { name: 'Navigasi utama' })
  for (const label of ['Dasbor', 'FEFO & suhu', 'Portal sopir', 'Studi kasus']) await expect(rail.getByRole('link', { name: label })).toBeVisible()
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

test('tombol "?" di kartu dan label jenis saran (satu per istilah per area), tanpa aria-describedby yatim', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Log gate-in' })).toBeVisible()
  const cardNames = async (sel: string) => (await page.locator(sel).getByRole('button', { name: /^Penjelasan: / })
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).sort()
  expect(await cardNames('#var')).toEqual(['Penjelasan: Akurasi stok', 'Penjelasan: Nilai waspada', 'Penjelasan: Value at Risk'])
  expect(await cardNames('#lead-time')).toEqual(['Penjelasan: Lead time'])
  expect(await cardNames('#demurrage')).toEqual(['Penjelasan: Demurrage'])
  const saran = await cardNames('#advisor')
  expect(saran.length).toBeGreaterThan(0)
  expect(new Set(saran).size).toBe(saran.length)
  // hover membuka penjelasan, kursor pergi menutupnya
  const lt = page.getByRole('button', { name: 'Penjelasan: Lead time' })
  await lt.hover()
  await expect(page.getByRole('dialog', { name: 'Apa itu lead time?' })).toBeVisible()
  await page.mouse.move(2, 2)
  await expect(page.getByRole('dialog', { name: 'Apa itu lead time?' })).toBeHidden()
  // jaringan kirim: peta berlabel + mutasi yang disarankan disorot
  const net = page.locator('#jaringan')
  await expect(net.getByRole('img', { name: /Jaringan kirim/ })).toBeVisible()
  await expect(net.locator('[data-advised]').filter({ visible: true })).toHaveCount(1)
  const orphans = await page.evaluate(() => [...document.querySelectorAll('[aria-describedby]')]
    .flatMap((e) => (e.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && !document.getElementById(id))))
  expect(orphans).toEqual([])
})

test('demurrage: tautan "Coba jadi sopir" mengisi kode Kejayan, ditolak, lalu kartu mencatat 1 truk ditolak', async ({ page }) => {
  await page.goto('/')
  const link = page.locator('#demurrage').getByRole('link', { name: 'Coba jadi sopir di gudang yang penuh →' })
  await expect(link).toHaveAttribute('href', '/checkin?coba=KJY')
  await expect(page.getByTestId('demurrage-session')).not.toContainText('belum ada truk')
  await link.click()
  await expect(page.getByLabel('Gudang tujuan', { exact: true })).toHaveValue('KJY')
  await expect(page.getByLabel('Kode booking (No. Surat Jalan)', { exact: true })).toHaveValue(/^SJ-/)
  await page.getByLabel('Nama sopir', { exact: true }).fill('Slamet Riyadi')
  await page.getByLabel('No. WhatsApp', { exact: true }).fill('081234566789')
  await page.getByLabel('Plat nomor', { exact: true }).fill('N 8456 KJ')
  await page.getByLabel('Foto truk & plat nomor', { exact: true }).setInputFiles(`${__dirname}/fixtures/truck.jpg`)
  await expect(page.getByRole('img', { name: 'Pratinjau foto truk' })).toBeVisible()
  await page.getByRole('button', { name: 'Daftar sekarang' }).click()
  await expect(page.getByRole('heading', { name: /PENUH/ })).toBeVisible()
  await page.goto('/')
  await expect(page.getByTestId('demurrage-session')).toContainText('1 truk ditolak di demo Anda')
})

test('/checkin?coba=KJY saat kode Kejayan sudah terpakai: terbuka tanpa error, form tidak terisi', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/checkin?coba=KJY')
  await expect(page.getByLabel('Gudang tujuan', { exact: true })).toHaveValue('KJY')
  await page.getByLabel('Nama sopir', { exact: true }).fill('Slamet Riyadi')
  await page.getByLabel('No. WhatsApp', { exact: true }).fill('081234566789')
  await page.getByLabel('Plat nomor', { exact: true }).fill('N 8456 KJ')
  await page.getByLabel('Foto truk & plat nomor', { exact: true }).setInputFiles(`${__dirname}/fixtures/truck.jpg`)
  await expect(page.getByRole('img', { name: 'Pratinjau foto truk' })).toBeVisible()
  await page.getByRole('button', { name: 'Daftar sekarang' }).click()
  await expect(page.getByRole('heading', { name: /PENUH/ })).toBeVisible()
  // kode KJY terpakai: buka lagi tautan yang sama di sesi yang sama
  await page.goto('/checkin?coba=KJY')
  await expect(page.getByRole('region', { name: 'Coba kode ini' })).toBeVisible()
  await expect(page.getByLabel('Kode booking (No. Surat Jalan)', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Gudang tujuan', { exact: true })).toHaveValue('')
  expect(errors).toEqual([])
})
