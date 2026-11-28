import { expect, test } from '@playwright/test'
import { skipTour } from './helpers'

test.beforeEach(({ page }) => skipTour(page))

test('studi kasus: VaR sama dengan kartu di dasbor, atribusi CC BY 4.0, teks tanpa istilah teknis, tanpa error konsol', async ({ page }) => {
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
  for (const name of ['Masalah', 'Apa yang dikerjakan gudang', 'Dampak di data demo', 'Asal data', 'Atribusi data', 'Keterbatasan', 'Kredit']) {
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

  await expect(page.locator('video')).toHaveCount(0)

  // teks halaman tanpa sebutan AI, istilah perangkat lunak, atau kata promosi. Di luar pemeriksaan: blok kredit dan
  // atribusi (wajib menyebut nama proyek pihak ketiga) dan isi pesan WhatsApp (salinan persis pesan ke sopir, berisi URL situs).
  const prose = await page.locator('main').evaluate((m) => {
    const c = m.cloneNode(true) as HTMLElement
    c.querySelectorAll('[aria-labelledby="kredit-h"], [data-testid="atribusi"], [data-wa-message]').forEach((e) => e.remove())
    return c.innerText
  })
  expect(prose.length).toBeGreaterThan(1000)
  expect(prose).not.toMatch(/\bAI\b|penguji|OpenWA|Baileys|sandbox|Drizzle|Vitest|Playwright|Postgres|Netlify|canggih|mulus|revolusioner|memberdayakan/i)

  // tautan detail teknis (README) menunjuk cabang yang berisi kode, bukan main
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
