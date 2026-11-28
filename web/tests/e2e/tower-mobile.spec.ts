import { expect, test } from '@playwright/test'
import { skipTour } from './helpers'

test.beforeEach(async ({ page }, info) => {
  if (!info.title.startsWith('tur:')) await skipTour(page)
})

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

test('tur: HP 390 px, tiap langkah popover seluruhnya di layar dan bagian yang disorot terlihat', async ({ page }) => {
  await page.goto('/')
  const vp = page.viewportSize()!
  const pop = page.locator('.driver-popover')
  const progress = pop.locator('.driver-popover-progress-text')
  await expect(pop).toBeVisible({ timeout: 15_000 })
  for (let i = 1; i <= 6; i++) {
    await expect(progress).toHaveText(`${i} dari 6`)
    await page.waitForTimeout(450) // animasi sorotan selesai
    const b = (await pop.boundingBox())!
    expect(b.x, `langkah ${i}`).toBeGreaterThanOrEqual(0)
    expect(b.y, `langkah ${i}`).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width, `langkah ${i}`).toBeLessThanOrEqual(vp.width)
    expect(b.y + b.height, `langkah ${i}`).toBeLessThanOrEqual(vp.height)
    // elemen yang disorot sudah digulir ke layar
    const r = await page.locator('.driver-active-element').evaluate((e) => {
      const x = e.getBoundingClientRect()
      return { top: x.top, bottom: x.bottom }
    })
    expect(r.bottom, `langkah ${i}`).toBeGreaterThan(0)
    expect(r.top, `langkah ${i}`).toBeLessThan(vp.height)
    if (i < 6) await pop.getByRole('button', { name: 'Lanjut' }).click()
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width)
  // rak tidak tertinggal tergulir mendatar (bagian paling mendesak di kiri)
  await page.keyboard.press('Escape')
  await expect(pop).toHaveCount(0)
  expect(await page.locator('[data-tour="rak"]').evaluate((e) => e.closest('.overflow-x-auto')?.scrollLeft ?? 0)).toBe(0)
})
