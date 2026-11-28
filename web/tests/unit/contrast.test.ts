import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, '../../src/app/globals.css'), 'utf8')

function token(name: string): string {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})\\b`))
  if (!m) throw new Error(`token --color-${name} (hex) tidak ditemukan di globals.css`)
  return m[1]
}

function lum(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const PAIRS: [string, string][] = [
  ['muted', 'card'], ['muted', 'page'], ['muted', 'raised'], ['ink-2', 'card'],
  ['kritis-ink', 'kritis-band'], ['waspada-ink', 'waspada-band'], ['aman-ink', 'card'],
]

describe('kontras teks (WCAG ≥ 4,5:1)', () => {
  it.each(PAIRS)('%s di atas %s', (fg, bg) => {
    expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5)
  })

  it('muted lebih gelap dari nilai lama #666c74', () => {
    expect(lum(token('muted'))).toBeLessThan(lum('#666c74'))
  })

  it('ink-2 lebih gelap dari nilai lama #50565e', () => {
    expect(lum(token('ink-2'))).toBeLessThan(lum('#50565e'))
  })
})
