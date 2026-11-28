import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, test } from 'vitest'
import { tempStatusWord } from '@/lib/tower-view'
import { zoneStatus } from '@/lib/domain/kpi'

// Seed demo: zona frozen MJK tidak boleh tampil "Normal" di jam mana pun pada hari anchor (hari ini WIB),
// padahal aplikasi menggeser anchor ke hari ini dan reseed tiap 00:00 WIB.
const dir = path.resolve(__dirname, '../../../pipeline/out/seed')
const rows = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
const anchor = rows('meta.csv')[0][0]
const mjkFrozen = rows('temperature_readings.csv')
  .filter(([w, z]) => w === 'MJK' && z === 'frozen')
  .map(([, zone, ts, c]) => ({ zone, ts: new Date(ts).toISOString(), celsius: Number(c) }))
const at = (hhmm: string) => new Date(`${anchor}T${hhmm}:00+07:00`)

function state(now: Date) {
  const visible = mjkFrozen.filter((r) => new Date(r.ts) <= now)
  const status = zoneStatus(visible, 'frozen', now)
  const latest = visible[visible.length - 1]
  return { status, word: tempStatusWord({ zone: 'frozen', currentC: latest.celsius, status }) }
}

describe('seed demo: MJK frozen menyimpang sepanjang hari anchor', () => {
  test('anchor 00:30 WIB → menyimpang (masih di luar target atau sempat)', () => {
    const s = state(at('00:30'))
    expect(s.status).toBe('menyimpang')
    expect(s.word).not.toBe('Normal')
  })
  test('anchor 23:30 WIB → tetap menyimpang ("sempat", kini normal)', () => {
    const s = state(at('23:30'))
    expect(s.status).toBe('menyimpang')
    expect(s.word).toBe('Sempat menyimpang · kini normal')
  })
  test('setiap 10 menit 00:00–23:59 WIB tidak pernah normal', () => {
    for (let m = 0; m < 24 * 60; m += 10) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0'), mm = String(m % 60).padStart(2, '0')
      expect(state(at(`${hh}:${mm}`)).status, `${hh}:${mm}`).toBe('menyimpang')
    }
    expect(state(at('23:59')).status).toBe('menyimpang')
  })
})
