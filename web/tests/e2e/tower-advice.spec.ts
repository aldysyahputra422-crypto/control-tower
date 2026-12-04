import { expect, test } from '@playwright/test'
import { skipTour } from './helpers'

test.beforeEach(({ page }) => skipTour(page))

const keysOf = (card: import('@playwright/test').Locator) =>
  card.getByTestId('advice-status').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))

test('saran mutasi: dikerjakan → selesai, tetap setelah muat ulang; sesi baru masih "Belum dikerjakan"', async ({ page, browser }) => {
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Saran tindakan' })
  const status = card.locator('[data-testid="advice-status"][data-key^="mutasi:"]').first()
  const key = await status.getAttribute('data-key')
  expect(key).toMatch(/^mutasi:[^:]+:[A-Z]{3}>[A-Z]{3}$/)
  const order = await keysOf(card)
  const line = status.getByTestId('advice-status-line')
  await expect(line).toHaveText('Belum dikerjakan')
  await expect(card.getByTestId('advice-count')).toContainText(`0 dari ${order.length}`)

  // pilih pelaksana dengan keyboard: Enter membuka daftar, panah memilih orang kedua
  await status.getByRole('button', { name: /^Tandai dikerjakan/ }).focus()
  await page.keyboard.press('Enter')
  const radios = status.getByRole('radio')
  await expect(radios.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(radios.nth(1)).toBeChecked()
  const who = (await status.locator('label').nth(1).textContent())!.trim()
  await status.getByRole('button', { name: 'Simpan' }).click()

  await expect(line).toHaveText(new RegExp(`^Dikerjakan · ${who} · \\d{2}\\.\\d{2} WIB$`))
  await expect(card.getByTestId('advice-count')).toContainText(`1 dari ${order.length}`)
  await status.getByRole('button', { name: /^Tandai selesai/ }).click()
  await expect(line).toHaveText(new RegExp(`^Selesai · ${who} · \\d{2}\\.\\d{2} WIB$`))
  await expect(status.getByTestId('advice-history')).toHaveText(/^Mulai dikerjakan \d{2}\.\d{2} WIB$/)
  await expect(status.getByRole('button')).toHaveCount(0)
  expect(await keysOf(card)).toEqual(order) // status tidak mengubah urutan

  await page.reload()
  const after = page.getByRole('region', { name: 'Saran tindakan' })
  const again = after.locator(`[data-testid="advice-status"][data-key="${key}"]`)
  await expect(again).toHaveAttribute('data-state', 'selesai')
  await expect(again.getByTestId('advice-status-line')).toContainText(`Selesai · ${who}`)
  await expect(after.getByTestId('advice-count')).toContainText(`1 dari ${order.length}`)
  expect(await keysOf(after)).toEqual(order)

  const ctx = await browser.newContext()
  const fresh = await ctx.newPage()
  await skipTour(fresh)
  await fresh.goto('/')
  const other = fresh.getByRole('region', { name: 'Saran tindakan' }).locator(`[data-testid="advice-status"][data-key="${key}"]`)
  await expect(other.getByTestId('advice-status-line')).toHaveText('Belum dikerjakan')
  await ctx.close()
})

test('gagal simpan: status kembali dan pesan jelas tampil', async ({ page }) => {
  await page.route('**/api/advice-actions', (r) => r.fulfill({ status: 500, body: '{}' }))
  await page.goto('/')
  const status = page.getByRole('region', { name: 'Saran tindakan' }).getByTestId('advice-status').first()
  await status.getByRole('button', { name: /^Tandai dikerjakan/ }).click()
  await status.getByRole('button', { name: 'Simpan' }).click()
  await expect(status.getByRole('alert')).toHaveText('Gagal menyimpan. Coba lagi.')
  await expect(status.getByTestId('advice-status-line')).toHaveText('Belum dikerjakan')
})
