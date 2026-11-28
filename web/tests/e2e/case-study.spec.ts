import { expect, test } from '@playwright/test'
import { VIDEO_READY } from '../../src/lib/case-study-copy'
import { skipTour } from './helpers'

test.beforeEach(({ page }) => skipTour(page))

test('studi kasus: VaR sama dengan kartu di dasbor, atribusi CC BY 4.0, video tersembunyi bila belum ada, tanpa error konsol', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  const homeVar = page.getByTestId('kpi-var')
  await expect(homeVar).toContainText('Rp')
  const homeRp = await homeVar.getAttribute('data-rp')
  const homeText = (await homeVar.textContent())!.replace(/\s+/g, ' ').trim()

  await page.goto('/studi-kasus')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('4 gudang produk dingin')
  for (const name of ['Masalah', 'Pendekatan', 'Dampak di data demo', 'Asal data', 'Atribusi data', 'Keterbatasan', 'Kredit']) {
    await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible()
  }

  // angka hidup, bukan tulisan tangan: Rp mentah dan teks tampilan sama persis dengan dasbor
  const csVar = page.getByTestId('cs-var')
  await expect(csVar).toHaveAttribute('data-rp', homeRp!)
  expect((await csVar.textContent())!.replace(/\s+/g, ' ').trim()).toBe(homeText)
  await expect(page.getByTestId('cs-demurrage')).toContainText('Rp')
  await expect(page.getByTestId('cs-demurrage-block')).toContainText(/\d+ truk ditolak sistem dalam 30 hari/)
  await expect(page.getByTestId('cs-akurasi')).toHaveText(/^\d{2},\d%$/)

  // atribusi DataCo dengan lisensi
  const attr = page.getByTestId('atribusi')
  await expect(attr).toContainText('DataCo SMART SUPPLY CHAIN FOR BIG DATA ANALYSIS')
  await expect(attr).toContainText('Mendeley Data')
  await expect(attr.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/')
  await expect(attr.getByRole('link', { name: '10.17632/8gx2fvg2k6.5' })).toHaveAttribute('href', 'https://doi.org/10.17632/8gx2fvg2k6.5')
  await expect(attr.getByRole('link', { name: /8gx2fvg2k6\/5/ })).toHaveAttribute('href', 'https://data.mendeley.com/datasets/8gx2fvg2k6/5')

  // tabel asal data: asli vs simulasi
  const table = page.getByRole('table')
  await expect(table.getByRole('row', { name: /Pola keterlambatan pengiriman/ })).toContainText('Asli (DataCo)')
  await expect(table.getByRole('row', { name: /Penolakan truk 30 hari/ })).toContainText('Simulasi')

  // bagian video mengikuti flag VIDEO_READY (uji unit menyamakannya dengan file public/demo-wa.mp4):
  // tanpa video, seluruh bagian (judul juga) tidak dirender
  const videoHeading = page.getByRole('heading', { level: 2, name: 'Video demo WhatsApp' })
  if (VIDEO_READY) {
    await expect(page.locator('video[src="/demo-wa.mp4"]')).toBeVisible()
    await expect(videoHeading).toBeVisible()
  } else {
    await expect(videoHeading).toHaveCount(0)
    await expect(page.locator('video')).toHaveCount(0)
  }

  // tautan file asumsi menunjuk cabang yang berisi kode, bukan main
  const fileLinks = page.locator('a[href*="/blob/"]')
  expect(await fileLinks.count()).toBeGreaterThan(0)
  for (const href of await fileLinks.evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
    expect(href).toMatch(/^https:\/\/github\.com\/aldysyahputra422-crypto\/control-tower\/blob\/feat\/control-tower\//)
  }

  // rail menandai halaman ini (desktop); halaman tidak menggulir mendatar
  const vw = page.viewportSize()!.width
  if (vw >= 768) {
    await expect(page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('link', { name: 'Studi kasus' })).toHaveAttribute('aria-current', 'page')
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vw)
  expect(errors).toEqual([])
})
