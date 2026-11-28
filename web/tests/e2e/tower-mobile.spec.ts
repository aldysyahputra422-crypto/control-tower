import { expect, test } from '@playwright/test'

test('HP 390 px: tab Gate-In satu baris tanpa terpotong halaman, kode tidak patah, popover "?" tetap di layar', async ({ page }) => {
  await page.goto('/')
  const vw = page.viewportSize()!.width
  const log = page.getByRole('region', { name: 'Log gate-in' })
  const tabs = log.getByRole('tab')
  await expect(tabs).toHaveCount(3)
  const tops = await tabs.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1) // tidak membungkus ke baris kedua
  for (const t of await tabs.all()) {
    expect(await t.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true) // label tab tidak terpotong
  }
  // halaman tidak menggulir mendatar
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vw)

  // kode gate pass dan jam slot satu baris (tidak patah di tengah)
  // satu tabel; di HP tiap baris ditata jadi kartu lewat CSS (bukan daftar kedua)
  const card = log.locator('tbody tr').first()
  await expect(log.getByRole('table')).toHaveCount(1)
  expect(await card.evaluate((e) => getComputedStyle(e).display)).toBe('grid')
  for (const re of [/^Gate Pass GP-/, /^\d{2}\.\d{2}–\d{2}\.\d{2}$/]) {
    const tok = card.locator('span.whitespace-nowrap').filter({ hasText: re }).first()
    await expect(tok).toBeVisible()
    // satu baris: tinggi kotak = satu tinggi baris (bukan dua)
    expect(await tok.evaluate((e) => new Set([...e.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size)).toBe(1)
    expect(await tok.evaluate((e) => e.getBoundingClientRect().height <= parseFloat(getComputedStyle(e).lineHeight) + 1)).toBe(true)
  }

  for (const name of ['Rusak/retur', 'Demurrage', 'Value at Risk', 'Truk hari ini']) {
    const btn = page.getByRole('button', { name: `Penjelasan: ${name}`, exact: true })
    await btn.scrollIntoViewIfNeeded()
    await btn.click()
    const panel = page.locator('[data-info-panel]')
    await expect(panel).toBeVisible()
    const box = (await panel.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(vw)
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  }
})
