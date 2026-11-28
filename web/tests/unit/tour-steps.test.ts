import { describe, expect, it } from 'vitest'
import { TOUR_SEEN_KEY, TOUR_STEPS } from '@/lib/tour-steps'

const words = (s: string) => s.trim().split(/\s+/).length

describe('tur dasbor', () => {
  it('6 langkah, judul ≤ 6 kata, isi ≤ 25 kata', () => {
    expect(TOUR_STEPS).toHaveLength(6)
    for (const s of TOUR_STEPS) {
      expect(words(s.title), s.title).toBeLessThanOrEqual(6)
      expect(words(s.body), s.title).toBeLessThanOrEqual(25)
    }
  })
  it('tanpa sebutan AI, penguji, atau sandbox', () => {
    for (const s of TOUR_STEPS) expect(`${s.title} ${s.body}`).not.toMatch(/\bAI\b|penguji|sandbox/i)
  })
  it('target unik dan berbentuk [data-tour="…"]', () => {
    const targets = TOUR_STEPS.map((s) => s.target)
    expect(new Set(targets).size).toBe(targets.length)
    for (const t of targets) expect(t).toMatch(/^\[data-tour="[a-z-]+"\]$/)
  })
  it('kunci localStorage berversi', () => {
    expect(TOUR_SEEN_KEY).toBe('ct_tour_seen_v1')
  })
})
