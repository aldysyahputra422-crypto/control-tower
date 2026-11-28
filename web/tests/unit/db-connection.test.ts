import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { selectConnectionString } from '@/lib/db/connection'
import { netlifyName, plan } from '../../scripts/sync-netlify-migrations.mjs'

const fail = () => { throw new Error('not configured') }

describe('selectConnectionString', () => {
  it('memakai DATABASE_URL bila diset (lokal & test), tanpa menyentuh Netlify', () => {
    expect(selectConnectionString({ DATABASE_URL: 'postgres://u@h/control_tower' }, () => 'postgres://netlify/db'))
      .toBe('postgres://u@h/control_tower')
  })
  it('jatuh ke koneksi Netlify Database bila DATABASE_URL kosong', () => {
    expect(selectConnectionString({}, () => 'postgres://u:p@db.netlify/main')).toBe('postgres://u:p@db.netlify/main')
    expect(selectConnectionString({ DATABASE_URL: '' }, () => 'postgres://u:p@db.netlify/main'))
      .toBe('postgres://u:p@db.netlify/main')
  })
  it('sslmode=require dibuat eksplisit verify-full (sama dengan @netlify/database)', () => {
    expect(selectConnectionString({}, () => 'postgres://u:p@h/db?sslmode=require'))
      .toBe('postgres://u:p@h/db?sslmode=verify-full')
    expect(selectConnectionString({}, () => 'postgres://u:p@h/db?sslmode=disable'))
      .toBe('postgres://u:p@h/db?sslmode=disable')
  })
  it('undefined bila tidak ada keduanya', () => {
    expect(selectConnectionString({}, fail)).toBeUndefined()
  })
  it('di Netlify (NETLIFY=true atau NETLIFY_DB_URL) kegagalan dilempar jelas, tanpa URL', () => {
    expect(() => selectConnectionString({ NETLIFY: 'true' }, fail)).toThrow(/Netlify Database.*not configured/)
    const secret = 'postgres://u:secret@h/db'
    const boom = () => { throw new Error('bad config') }
    expect(() => selectConnectionString({ NETLIFY_DB_URL: secret }, boom)).toThrow(/bad config/)
    try { selectConnectionString({ NETLIFY_DB_URL: secret }, boom) } catch (e) {
      expect((e as Error).message).not.toContain('secret')
    }
  })
  it('di luar Netlify kegagalan tetap undefined (perilaku lokal tidak berubah)', () => {
    expect(selectConnectionString({ NETLIFY: 'false' }, fail)).toBeUndefined()
  })
})

describe('migrasi Netlify Database', () => {
  it('setiap migrasi Drizzle punya salinan identik bernama <timestamp>_<slug>.sql, urutan leksikografis = urutan journal', () => {
    const root = path.resolve(__dirname, '../..')
    const items = plan(root) as { from: string; to: string }[]
    expect(items.length).toBeGreaterThan(0)
    for (const { from, to } of items) {
      expect(path.basename(to)).toMatch(/^\d{14}_[a-z0-9_-]+\.sql$/)
      expect(fs.readFileSync(to, 'utf8')).toBe(fs.readFileSync(from, 'utf8'))
    }
    const names = items.map((i) => path.basename(i.to))
    expect([...names].sort()).toEqual(names)
    const onDisk = fs.readdirSync(path.join(root, 'netlify/database/migrations')).sort()
    expect(onDisk).toEqual(names)
  })
  it('nama dari entry journal', () => {
    expect(netlifyName({ when: 1795756957993, tag: '0000_init' })).toBe('20261127052237_init.sql')
  })
})
