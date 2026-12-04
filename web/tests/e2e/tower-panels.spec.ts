import { expect, test } from '@playwright/test'
import path from 'node:path'
import { skipTour } from './helpers'

test.beforeEach(({ page }) => skipTour(page))

const TRUCK = path.join(__dirname, 'fixtures', 'truck.jpg')

const rp = async (loc: import('@playwright/test').Locator) => Number(await loc.getAttribute('data-rp'))

test('rak FEFO: 4 baris, header pita = legenda, total Kritis + Expired = Value at Risk KPI', async ({ page }) => {
  await page.goto('/')
  const fefo = page.getByRole('region', { name: 'Rak FEFO per gudang' })
  const legend = fefo.getByRole('list', { name: 'Status FEFO: legenda dan total' })
  for (const t of ['Expired', 'Kritis', '1–30 hari lagi', 'Mutasi atau clearance', 'Waspada', 'Aman', 'Kirim normal']) await expect(legend).toContainText(t)

  await expect(fefo.locator('[data-testid^="fefo-"]:not([data-testid^="fefo-var"])')).toHaveCount(4)
  await expect(fefo.getByRole('list', { name: /^Batch di Gudang / })).toHaveCount(4)
  // baris diurutkan dari Value at Risk terbesar
  const order = await fefo.locator('[data-testid^="fefo-var-"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-rp'))))
  expect(order).toEqual([...order].sort((a, b) => b - a))

  const kpi = await rp(page.getByTestId('kpi-var'))
  expect(kpi).toBeGreaterThan(0)
  let rowSum = 0
  for (const code of ['KJY', 'SDA', 'MJK', 'SBY']) {
    rowSum += await rp(fefo.getByTestId(`row-band-${code}-hitam`)) + await rp(fefo.getByTestId(`row-band-${code}-merah`))
  }
  expect(rowSum).toBe(kpi)
  expect(await rp(fefo.getByTestId('band-hitam')) + await rp(fefo.getByTestId('band-merah'))).toBe(kpi)
  expect(await rp(fefo.getByTestId('fefo-var'))).toBe(kpi)

  // tidak ada lagi glyph bentuk lama (●▲◆■) atau kotak bertulisan "hr"
  await expect(page.locator('svg[viewBox="0 0 10 10"]')).toHaveCount(0)
  await expect(fefo.getByRole('list', { name: 'Legenda status batch' })).toHaveCount(0)
  await expect(fefo.locator('[data-batch]', { hasText: /\S/ })).toHaveCount(0)
})

test('klik balok Kritis membuka callout ber-stempel, lalu detail batch dengan nilai Rp', async ({ page }) => {
  await page.goto('/')
  const fefo = page.getByRole('region', { name: 'Rak FEFO per gudang' })
  const block = fefo.locator('[data-band="merah"]').first()
  const label = (await block.getAttribute('aria-label'))!
  const [, batchId, sku] = label.match(/^Batch (B-\d+), ([^,]+),/)!
  await block.click()
  await expect(block).toHaveAttribute('aria-expanded', 'true')

  const callout = page.getByTestId('batch-callout')
  await expect(callout).toBeVisible()
  await expect(callout).toHaveAccessibleName(sku)
  await expect(callout).toContainText(batchId)
  await expect(callout).toContainText(/Kritis · \d+ hari lagi/)
  await expect(callout.locator('[data-stamp]')).toContainText(/\d+\s*hari/)
  await expect(callout).toContainText(/(Chilled|Frozen) · \d+ karton · exp \d{1,2} \w{3}/)
  await expect(callout).toContainText(/Rp [\d.,]+( jt| M)?/)

  await callout.getByRole('button', { name: 'Lihat detail' }).click()
  const detail = page.getByRole('dialog', { name: sku }).and(page.locator('dialog'))
  await expect(detail).toBeVisible()
  await expect(detail).toContainText(batchId)
  await expect(detail).toContainText('Kritis')
  await expect(detail).toContainText(/Nilai stok\s*Rp [\d.,]+( jt)?/)
  await expect(detail).toContainText(/Kedaluwarsa\s*\w+, \d{1,2} \w{3} \d{4}/)
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await expect(callout).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(callout).toBeHidden()
  await expect(block).toBeFocused()
  await expect(block).toHaveAttribute('aria-expanded', 'false')
})

test('"Tangani minggu ini": ≤ 7 hari urut sisa hari; klik baris membuka balok yang sama di rak', async ({ page }) => {
  await page.goto('/')
  const week = page.getByRole('region', { name: 'Tangani minggu ini' })
  await expect(week.getByTestId('minggu-blocked')).toContainText(/\d+ batch diblokir/)
  await expect(week.getByTestId('minggu-blocked')).toContainText('tidak bisa dijual')
  const rows = week.getByRole('list', { name: 'Batch yang harus ditangani' }).locator('[data-open-batch]')
  const n = await rows.count()
  expect(n).toBeGreaterThan(0)
  expect(n).toBeLessThanOrEqual(10)
  const days = await rows.locator('[data-stamp]').evaluateAll((els) => els.map((e) => Number(e.textContent!.match(/\d+/)![0])))
  expect(days).toEqual([...days].sort((a, b) => a - b))
  expect(Math.max(...days)).toBeLessThanOrEqual(7)

  const row = rows.nth(1)
  const id = (await row.getAttribute('data-open-batch'))!
  await row.click()
  const callout = page.getByTestId('batch-callout')
  await expect(callout).toBeVisible()
  await expect(callout).toContainText(id)
  await expect(page.locator(`[data-batch="${id}"]`)).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(callout).toBeHidden()
  await expect(row).toBeFocused()

  // "Lihat semua N" membuka seluruh batch Kritis
  const more = week.getByRole('button', { name: /^Lihat semua \d+$/ })
  const total = Number((await more.textContent())!.match(/\d+/)![0])
  await more.click()
  await expect(rows).toHaveCount(total)
})

test('ringkasan pita per gudang membuka daftar batch berukuran penuh; baris membuka callout balok yang sama', async ({ page }) => {
  await page.goto('/')
  const summary = page.getByTestId('row-band-SDA-kuning')
  const n = Number(await summary.getAttribute('data-count'))
  expect(n).toBeGreaterThan(0)
  const btn = summary.getByRole('button', { name: new RegExp(`^${n} batch waspada .* di Sidoarjo, lihat daftar$`) })
  const box = await btn.boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await btn.click()

  const drawer = page.getByRole('dialog', { name: 'Waspada · Gudang Sidoarjo' })
  await expect(drawer).toBeVisible()
  const rows = drawer.getByRole('list', { name: 'Daftar batch Waspada' }).getByRole('button')
  await expect(rows).toHaveCount(n)
  await expect(rows.first()).toHaveAccessibleName(/, Waspada/)
  for (const r of await rows.all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  const days = await rows.locator('[data-stamp]').evaluateAll((els) => els.map((e) => Number(e.textContent!.match(/\d+/)![0])))
  expect(days).toEqual([...days].sort((a, b) => a - b))

  const id = (await rows.nth(2).getAttribute('data-open-batch'))!
  await rows.nth(2).click()
  await expect(drawer).toBeHidden()
  const callout = page.getByTestId('batch-callout')
  await expect(callout).toBeVisible()
  await expect(callout).toContainText(id)
  await expect(callout).toContainText(/Waspada · \d+ hari lagi/)
  await expect(page.locator(`[data-batch="${id}"]`)).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(callout).toBeHidden()
  await expect(btn).toBeFocused()

  // "N batch diblokir" membuka daftar Expired semua gudang
  const blocked = page.getByTestId('minggu-blocked')
  const total = Number((await blocked.textContent())!.match(/(\d+) batch diblokir/)![1])
  await blocked.click()
  const exp = page.getByRole('dialog', { name: 'Expired · semua gudang' })
  await expect(exp.getByRole('list', { name: 'Daftar batch Expired' }).getByRole('button')).toHaveCount(total)
  await exp.getByRole('button', { name: 'Tutup' }).click()
  await expect(exp).toBeHidden()
  await expect(blocked).toBeFocused()
})

test('ringkasan pita lewat keyboard: Enter membuka daftar, Enter pada baris membuka callout, Esc kembali ke ringkasan', async ({ page }) => {
  await page.goto('/')
  const btn = page.getByTestId('row-band-SDA-hijau').getByRole('button')
  const n = Number(await page.getByTestId('row-band-SDA-hijau').getAttribute('data-count'))
  await btn.focus()
  await page.keyboard.press('Enter')
  const drawer = page.getByRole('dialog', { name: 'Aman · Gudang Sidoarjo' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('list', { name: 'Daftar batch Aman' }).getByRole('button')).toHaveCount(n)
  // Esc menutup laci dan fokus kembali ke ringkasan
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(btn).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(drawer).toBeVisible()
  const first = drawer.getByRole('list', { name: 'Daftar batch Aman' }).getByRole('button').first()
  const id = (await first.getAttribute('data-open-batch'))!
  await first.focus()
  await page.keyboard.press('Enter')
  const callout = page.getByTestId('batch-callout')
  await expect(callout).toBeFocused()
  await expect(callout).toContainText(id)
  await expect(callout).toContainText(/Aman · \d+ hari lagi/)
  await page.keyboard.press('Escape')
  await expect(callout).toBeHidden()
  await expect(btn).toBeFocused()
})

test('advisor menampilkan saran mutasi KJY → SBY', async ({ page }) => {
  // Semua gudang: defisit Yoghurt Stroberi di Surabaya dibagi menurut FEFO lintas sumber —
  // batch Sidoarjo (sisa 3 hari) mendapatkannya lebih dulu, tanpa alokasi ganda.
  await page.goto('/')
  const all = page.getByRole('region', { name: 'Saran tindakan' }).getByRole('listitem')
  // count() tidak menunggu: tunggu daftar tersaji (streaming Suspense) dulu lewat assertion yang mencoba ulang.
  await expect(all.first()).toBeVisible()
  expect(await all.count()).toBeGreaterThan(0)
  expect(await all.count()).toBeLessThanOrEqual(6)
  const toSby = all.filter({ hasText: /Yoghurt Stroberi 200 ml .* ke Gudang Surabaya/ })
  const qty = (await toSby.allInnerTexts()).map((t) => Number(t.match(/Pindahkan (\d+) karton/)![1]))
  expect(qty.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(58)
  await expect(all.filter({ hasText: 'Gudang Sidoarjo (Sidoarjo) → Gudang Surabaya (Surabaya) · ±25 km · ±1 jam' })).toHaveCount(1)

  // Filter Kejayan: saran dari sudut gudang itu → mutasi Kejayan ke Surabaya
  await page.goto('/?gudang=KJY')
  const advisor = page.getByRole('region', { name: 'Saran tindakan' })
  const mutasi = advisor.getByRole('listitem').filter({ hasText: 'Gudang Kejayan (Pasuruan) → Gudang Surabaya (Surabaya)' }).first()
  await expect(mutasi).toContainText('Mutasi stok')
  // saran defrost Kejayan bisa di atasnya: label Rp ada di atas (saran utama) atau di bawah angka (daftar)
  await expect(mutasi).toContainText(/Bisa diselamatkan\s*Rp [\d.,]+|Rp [\d.,]+ jt\s*Bisa diselamatkan/)
  // filter ke Mojokerto → saran KJY hilang
  await page.goto('/?gudang=MJK')
  await expect(page.getByRole('region', { name: 'Saran tindakan' })).not.toContainText('Gudang Kejayan (Pasuruan) →')
})

test('zona frozen MJK berstatus Menyimpang', async ({ page }) => {
  await page.goto('/')
  const row = page.getByTestId('fefo-MJK')
  // keadaan sekarang ada di kata statusnya: "Sempat menyimpang · kini normal" atau "Menyimpang · masih di luar target"
  await expect(row.getByTestId('temp-frozen')).toContainText(/Frozen\s*−?\d+,\d °C\s*(Sempat menyimpang · kini normal|Menyimpang · masih di luar target)/)
  await expect(row.getByTestId('temp-frozen')).toContainText('di luar target lebih dari 30 menit dalam 24 jam terakhir')
  await expect(row.getByTestId('temp-chilled')).toContainText(/Chilled\s*\d+,\d °C\s*Normal/)
  await expect(page.getByRole('region', { name: 'Rak FEFO per gudang' })).toContainText('target chilled 2–8 °C, frozen ≤ −18 °C')
  // filter gudang: hanya satu baris
  await page.goto('/?gudang=SDA')
  await expect(page.getByTestId('fefo-SDA')).toBeVisible()
  await expect(page.getByTestId('fefo-MJK')).toHaveCount(0)
})

test('tombol "?" FEFO bisa dibuka keyboard dan ditutup Esc', async ({ page }) => {
  await page.goto('/')
  const btn = page.getByRole('button', { name: 'Penjelasan: Rak FEFO' })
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
  const log = page.getByRole('region', { name: 'Log gate-in' })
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
  await thumb.scrollIntoViewIfNeeded() // gambar loading="lazy": baru dimuat saat dekat layar (panel panduan menambah tinggi halaman)
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
  // yang tersimpan & disajikan adalah PNG hasil stilisasi, bukan JPEG asli
  const photo = await page.request.get((await img.getAttribute('src'))!)
  expect(photo.ok()).toBe(true)
  expect(photo.headers()['content-type']).toMatch(/^image\/(png|webp)$/)
  await thumb.click()
  const modal = page.getByRole('dialog', { name: new RegExp(`Foto truk ${plate}`) })
  await expect(modal).toBeVisible()
  await expect(modal.getByRole('img')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()

  // baris contoh dari seed (tanpa foto) → ilustrasi vektor truk berisi platnya, juga di modal
  await expect(log.getByText('Tanpa foto')).toHaveCount(0)
  const seedThumb = log.getByRole('button', { name: /^Lihat ilustrasi truk / }).first()
  await expect(seedThumb).toBeVisible()
  const seedPlate = (await seedThumb.getAttribute('aria-label'))!.replace('Lihat ilustrasi truk ', '')
  await expect(seedThumb.getByTestId('truck-illustration').locator('text')).toHaveText(seedPlate)
  await seedThumb.click()
  const ill = page.getByRole('dialog', { name: `Ilustrasi truk ${seedPlate}` })
  await expect(ill).toBeVisible()
  await expect(ill.getByRole('img', { name: `Ilustrasi truk ${seedPlate}` }).locator('text')).toHaveText(seedPlate)
  await page.keyboard.press('Escape')
  await expect(ill).toBeHidden()

  // baris contoh dari seed tidak bisa diubah
  // "Data contoh" disebut sekali di keterangan tabel, tidak per baris
  await expect(log.locator('caption')).toContainText('Baris tanpa tombol adalah data contoh')
  await expect(log.locator('tbody')).not.toContainText('Data contoh – tidak bisa diubah')

  await row.getByRole('button', { name: 'Tandai tiba' }).click()
  await expect(row.getByTestId('booking-status')).toHaveText('Tiba')
  await expect(row.getByRole('button', { name: 'Tandai tiba' })).toHaveCount(0)
  await row.getByRole('button', { name: 'Selesai' }).click()
  await expect(row.getByTestId('booking-status')).toHaveText('Selesai')
})

/** Status suhu yang menyimpang di kolom kiri rak adalah tautan ke grafik 24 jam (tab stop sebelum rak). */
async function skipTempLinks(page: import('@playwright/test').Page) {
  for (let i = 0; i < 2; i++) {
    const href = await page.evaluate(() => document.activeElement?.getAttribute('href') ?? '')
    if (!href.startsWith('#suhu-')) return
    await page.keyboard.press('Tab')
  }
}

test('rak FEFO: satu tab stop per gudang, panah di dalam rak, Enter membuka callout, tautan lewati ke Advisor', async ({ page }) => {
  await page.goto('/')
  const fefo = page.getByRole('region', { name: 'Rak FEFO per gudang' })
  const rowIds = await fefo.locator('[data-testid^="fefo-"]:not([data-testid^="fefo-var"])').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!))
  const first = page.getByTestId(rowIds[0]).locator('[data-batch]')
  const second = page.getByTestId(rowIds[1]).locator('[data-batch]')
  await expect(page.getByTestId(rowIds[0]).locator('[data-batch][tabindex="0"]')).toHaveCount(1)
  const n = await first.count()
  expect(n).toBeGreaterThan(20)

  // Tab masuk ke rak pertama: fokus di balok paling kiri (paling mendesak)
  await page.getByRole('button', { name: 'Penjelasan: Rak FEFO' }).focus()
  await page.keyboard.press('Tab') // tautan lewati
  await page.keyboard.press('Tab')
  await skipTempLinks(page)
  await expect(first.first()).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(first.nth(1)).toBeFocused()
  await expect(first.nth(1)).toHaveAttribute('tabindex', '0')
  await expect(first.first()).toHaveAttribute('tabindex', '-1')
  await page.keyboard.press('End')
  await expect(first.nth(n - 1)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(first.first()).toBeFocused()

  // atas/bawah = tumpukan yang sama (Expired: selalu ≥ 2 balok bertumpuk di seed)
  await page.keyboard.press('ArrowUp')
  const up = page.locator(':focus')
  await expect(up).toHaveAttribute('data-stack', '1')
  await expect(up).toHaveAttribute('data-band', (await first.first().getAttribute('data-band'))!)
  await page.keyboard.press('ArrowDown')
  await expect(first.first()).toBeFocused()

  // Enter membuka callout, Esc menutup dan fokus kembali
  await page.keyboard.press('Enter')
  const callout = page.getByTestId('batch-callout')
  await expect(callout).toBeVisible()
  await expect(callout).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(callout).toBeHidden()
  await expect(first.first()).toBeFocused()

  // Tab keluar dari rak: ke 4 tombol ringkasan pita baris itu (pengganti berukuran penuh), lalu balok pertama rak berikutnya
  const code = rowIds[0].replace('fefo-', '')
  for (const st of ['hitam', 'merah', 'kuning', 'hijau']) {
    await page.keyboard.press('Tab')
    await expect(page.getByTestId(`row-band-${code}-${st}`).getByRole('button')).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await skipTempLinks(page)
  await expect(second.first()).toBeFocused()

  // tautan lewati: muncul saat difokus, memindahkan fokus ke Advisor
  await page.getByRole('button', { name: 'Penjelasan: Rak FEFO' }).focus()
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Lewati ke saran tindakan' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('#advisor')).toBeFocused()
})

test('suhu 24 jam: 8 grafik, bentrok defrost Kejayan, saran defrost, tautan dari rak', async ({ page }) => {
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Suhu 24 jam' })
  await expect(card.getByRole('img', { name: /^Suhu (chilled|frozen) Gudang / })).toHaveCount(8)
  await expect(card.getByTestId('suhu-KJY-frozen-clash')).toHaveText('Defrost 09.30 dan 14.00 bentrok dengan jam bongkar')
  await expect(card.locator('[data-testid$="-clash"]')).toHaveCount(1)

  const advice = page.getByRole('region', { name: 'Saran tindakan' }).getByRole('listitem').filter({ hasText: 'Jadwal defrost' })
  await expect(advice).toHaveCount(1)
  await expect(advice).toContainText('Geser defrost ruang frozen Gudang Kejayan 09.30 → 11.30')
  await expect(advice).toContainText('Jadwal 14.00 juga bentrok → 16.30.')

  // status "Sempat menyimpang" di rak FEFO menautkan ke grafik gudangnya
  await page.getByTestId('fefo-MJK').getByRole('link', { name: /menyimpang/i }).click()
  await expect(page).toHaveURL(/#suhu-MJK$/)
  await expect(page.locator('#suhu-MJK')).toBeInViewport()

  // filter satu gudang: hanya 2 grafik
  await page.goto('/?gudang=SDA')
  await expect(page.getByRole('region', { name: 'Suhu 24 jam' }).getByRole('img', { name: /^Suhu / })).toHaveCount(2)
})
