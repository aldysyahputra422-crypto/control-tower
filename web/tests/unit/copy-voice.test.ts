import { describe, expect, it } from 'vitest'
import type { CaseStudyNumbers } from '@/lib/case-study'
import * as copy from '@/lib/case-study-copy'
import { TOUR_STEPS } from '@/lib/tour-steps'
import { ADVICE_KIND, TERMS } from '@/lib/tower-view'

/** Suara teks (Global Constraints): tanpa sebutan AI, istilah perangkat lunak, atau kata promosi. */
const FORBIDDEN = /\bAI\b|penguji|OpenWA|Baileys|sandbox|Drizzle|Vitest|Playwright|Postgres|Netlify|canggih|mulus|revolusioner|memberdayakan/i
const MAX_WORDS = 25

/** Blok yang wajib menyebut nama dan lisensi pihak ketiga, atau hanya berisi label tautan. */
const EXEMPT = new Set(['CREDITS', 'ATTRIBUTION', 'LINKS'])

const n: CaseStudyNumbers = {
  valueAtRisk: 840_300_000, batchesAtRisk: 50, stockValue: 5_843_697_000, stockAccuracy: 0.986, rangeDays: 30,
  demurrage: { trucks: 31, rupiah: 23_250_000 }, lowAccuracy: ['Sidoarjo'], routesTotal: 8,
  slowRoutes: [{ label: 'Pabrik Gresik → Kejayan', avgHours: 7.6, targetHours: 3.6, delayPct: 1.1 }],
  topAdvice: [],
} as unknown as CaseStudyNumbers

/** Semua teks (string dan hasil fungsi kalimat) di dalam nilai, tanpa URL. */
function collect(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') {
    if (!/^https?:\/\//.test(v)) out.push(v)
  } else if (typeof v === 'function') {
    const arg = v.length === 2 ? ['Potensi', 1_000_000] : v === copy.IMPACT.routes.line ? [n.slowRoutes[0]] : [n]
    collect((v as (...a: unknown[]) => unknown)(...arg), out)
  } else if (Array.isArray(v)) {
    for (const x of v) collect(x, out)
  } else if (v && typeof v === 'object') {
    for (const x of Object.values(v)) collect(x, out)
  }
  return out
}

const sentences = (s: string) => s.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean)
const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

const caseStudy = Object.entries(copy).filter(([k]) => !EXEMPT.has(k)).flatMap(([k, v]) => collect(v).map((s) => [k, s] as const))
const dashboard = [
  ...collect(TERMS).map((s) => ['TERMS', s] as const),
  ...collect(ADVICE_KIND).map((s) => ['ADVICE_KIND', s] as const),
  ...collect(TOUR_STEPS).map((s) => ['TOUR_STEPS', s] as const),
]

describe('suara teks studi kasus dan dasbor', () => {
  it('mengumpulkan teks dari semua blok', () => {
    expect(caseStudy.length).toBeGreaterThan(40)
    expect(dashboard.length).toBeGreaterThan(40)
  })

  it('tanpa sebutan AI, istilah perangkat lunak, atau kata promosi (di luar blok kredit/atribusi)', () => {
    for (const [k, s] of [...caseStudy, ...dashboard]) expect(s, k).not.toMatch(FORBIDDEN)
  })

  it(`tidak ada kalimat lebih dari ${MAX_WORDS} kata`, () => {
    for (const [k, s] of [...caseStudy, ...dashboard]) {
      for (const x of sentences(s)) expect(words(x), `${k}: ${x}`).toBeLessThanOrEqual(MAX_WORDS)
    }
  })

  it('tanpa pola "bukan X, melainkan Y" dan em dash beruntun', () => {
    for (const [k, s] of [...caseStudy, ...dashboard]) {
      expect(s, k).not.toMatch(/\bmelainkan\b/i)
      expect(s, k).not.toMatch(/—.*—/)
    }
  })

  it('kalimat WhatsApp studi kasus sesuai brief', () => {
    expect(JSON.stringify(copy)).toContain('Sopir langsung menerima kabar lewat WhatsApp: diterima dengan Gate Pass, atau ditolak dengan jadwal pengganti.')
  })

  it('balok rak = batch, sama di kartu FEFO dan tur', () => {
    const term = 'satu balok = satu batch (satu kelompok produksi)'
    expect(TERMS.fefo.hint.toLowerCase()).toContain(term)
    expect(TOUR_STEPS.find((s) => s.target === '[data-tour="rak"]')!.body.toLowerCase()).toContain(term)
  })
})
