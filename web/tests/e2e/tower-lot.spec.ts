import { expect, test, type Page } from '@playwright/test'
import { skipTour } from './helpers'

test.beforeEach(({ page }) => skipTour(page))

const LOT = 'GRS-YGS-001'
const LOT_BATCHES = ['B-0078', 'B-0240', 'B-0241']

const rackBlock = (page: Page, id: string) => page.locator(`#fefo [data-batch="${id}"]`)
/** Balok rak Yoghurt Stroberi dari lot lain. */
const otherYogBlocks = (page: Page) => page.locator(`#fefo [data-batch][data-sku="YOG-STR-200"]:not([data-lot="${LOT}"])`)

async function expectHeld(page: Page, held: boolean) {
  for (const id of LOT_BATCHES) {
    if (held) await expect(rackBlock(page, id)).toHaveAttribute('data-held', '1')
    else await expect(rackBlock(page, id)).not.toHaveAttribute('data-held')
  }
  expect(await otherYogBlocks(page).count()).toBeGreaterThan(0)
  await expect(otherYogBlocks(page).and(page.locator('[data-held]'))).toHaveCount(0)
}

test('cari B-0078 → 3 gudang; tahan → rak "Ditahan"; tetap setelah muat ulang; sesi baru bebas; lepas', async ({ page, browser }) => {
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Lacak & tahan lot' })
  await card.getByRole('searchbox').fill('B-0078')
  await card.getByRole('button', { name: 'Cari' }).click()

  const result = card.getByTestId('lot-result')
  await expect(result).toHaveAttribute('data-lot', LOT)
  await expect(card.getByTestId('lot-head')).toHaveText(/^Lot GRS-YGS-001 · Pabrik Gresik · produksi (\d{1,2} \w{3} \d{4}) · Yoghurt Stroberi 200 ml · kedaluwarsa \d{1,2} \w{3} \d{4}$/)
  // produksi = tanggal terima (kedaluwarsa − 45 hari), tidak lebih lambat dari "Diterima"
  const prod = (await card.getByTestId('lot-head').textContent())!.match(/produksi (\d{1,2} \w{3})/)![1]
  await expect(card.getByTestId('lot-batch').first()).toContainText(`Diterima ${prod}`)
  await expect(card.getByTestId('lot-found')).toHaveText(/^Ditemukan di 3 gudang · 129 karton · Rp 16,0 jt · \d,\d+ dtk$/)
  await expect(card.getByTestId('lot-batch')).toHaveCount(3)
  await expect(card.getByTestId('lot-batch').first()).toContainText('kedatangan sebelum 30 hari terakhir')
  await expect(card.getByTestId('lot-others')).toContainText('tetap Boleh keluar')
  await expect(page).toHaveURL(new RegExp(`lot=${LOT}`))
  await expectHeld(page, false)

  await card.getByRole('button', { name: 'Tahan lot ini' }).click()
  const radios = card.getByRole('radio')
  await expect(radios.first()).toBeFocused()
  await expect(radios.first()).toBeChecked()
  const who = (await card.locator('fieldset label').first().textContent())!.trim()
  expect(who).toBe('Andi, Supervisor QA Gudang Sidoarjo')
  await card.getByRole('button', { name: 'Simpan' }).click()
  await expect(card.getByTestId('lot-hold-line')).toHaveText(new RegExp(`^Ditahan · ${who} · \\d{2}\\.\\d{2} WIB$`))
  await expect(card.getByRole('button', { name: 'Lepas tahanan' })).toBeFocused()
  await expectHeld(page, true)
  await expect(page.getByTestId('rack-held-note')).toContainText(`lot ${LOT} (3 batch)`)
  await expect(rackBlock(page, 'B-0078')).toHaveAttribute('aria-label', /, lot ditahan$/)

  await page.reload()
  await expectHeld(page, true)
  const again = page.getByRole('region', { name: 'Lacak & tahan lot' })
  await expect(again.getByTestId('lot-result')).toHaveAttribute('data-held', '1') // ?lot= di URL membuka hasil
  await expect(again.getByTestId('lot-hold-line')).toContainText(`Ditahan · ${who}`)

  const ctx = await browser.newContext()
  const fresh = await ctx.newPage()
  await skipTour(fresh)
  await fresh.goto(`/?lot=${LOT}`)
  await expect(fresh.getByTestId('lot-hold')).toHaveAttribute('data-state', 'bebas')
  await expectHeld(fresh, false)
  await ctx.close()

  await again.getByRole('button', { name: 'Lepas tahanan' }).click()
  await expect(again.getByTestId('lot-hold')).toHaveAttribute('data-state', 'bebas')
  await expectHeld(page, false)
  await expect(page.getByTestId('rack-held-note')).toHaveCount(0)
  await page.reload()
  await expectHeld(page, false)
})

test('nama SKU → daftar lot; pilih lot membuka detailnya', async ({ page }) => {
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Lacak & tahan lot' })
  await card.getByRole('button', { name: 'yoghurt stroberi' }).click()
  const list = card.getByTestId('lot-list')
  await expect(list).toContainText('paling dekat kedaluwarsa')
  const rows = list.getByRole('button')
  expect(await rows.count()).toBeLessThanOrEqual(8)
  await expect(rows.first()).toContainText(LOT)
  await rows.nth(1).click()
  await expect(card.getByTestId('lot-result')).toBeVisible()
  await card.getByRole('searchbox').fill('zzz tidak ada')
  await card.getByRole('searchbox').press('Enter')
  await expect(card.getByTestId('lot-none')).toBeVisible()
})

test('popover batch di rak: "Lacak lot ini" mengisi pencarian dan menggulir ke kartu lot', async ({ page, isMobile }) => {
  test.skip(isMobile, 'balok rak diuji di desktop')
  await page.goto('/')
  await rackBlock(page, 'B-0241').click()
  const callout = page.getByTestId('batch-callout')
  await expect(callout.getByTestId('callout-lot')).toContainText(LOT)
  await callout.getByRole('link', { name: 'Lacak lot ini' }).click()
  const card = page.getByRole('region', { name: 'Lacak & tahan lot' })
  await expect(card.getByRole('searchbox')).toHaveValue(LOT)
  await expect(card.getByRole('searchbox')).toBeFocused()
  await expect(card.getByTestId('lot-result')).toHaveAttribute('data-lot', LOT)
  await expect(card).toBeInViewport()
  await expect(callout).toHaveCount(0)

  // dari dialog detail juga
  await rackBlock(page, 'B-0078').click()
  await page.getByTestId('batch-callout').getByRole('button', { name: /Lihat detail/ }).click()
  const dialog = page.locator('dialog[open]')
  await expect(dialog).toContainText(`Lot ${LOT}`)
  await dialog.getByRole('link', { name: 'Lacak lot ini' }).click()
  await expect(dialog).toBeHidden()
  await expect(card.getByRole('searchbox')).toBeFocused()
})

test('gagal tahan: tanda kembali dan pesan jelas tampil', async ({ page }) => {
  await page.route('**/api/lot-holds', (r) => r.fulfill({ status: 500, body: '{}' }))
  await page.goto(`/?lot=${LOT}`)
  const card = page.getByRole('region', { name: 'Lacak & tahan lot' })
  await card.getByRole('button', { name: 'Tahan lot ini' }).click()
  await card.getByRole('button', { name: 'Simpan' }).click()
  await expect(card.getByRole('alert')).toHaveText('Gagal menyimpan. Coba lagi.')
  await expect(card.getByTestId('lot-hold')).toHaveAttribute('data-state', 'bebas')
  await expectHeld(page, false)
})
