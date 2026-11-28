import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { photoStore } from '@/lib/storage/photos'

let dir: string
const saved = { PHOTO_DIR: process.env.PHOTO_DIR, PHOTO_STORE: process.env.PHOTO_STORE }

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'photos-'))
  process.env.PHOTO_DIR = path.join(dir, 'nested')
  delete process.env.PHOTO_STORE
})
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

describe('photoStore (filesystem)', () => {
  test('put lalu get mengembalikan byte & contentType yang sama', async () => {
    const data = new Uint8Array([0, 1, 2, 250, 255])
    await photoStore.put('truck-1.jpg', data, 'image/jpeg')
    const got = await photoStore.get('truck-1.jpg')
    expect(got).not.toBeNull()
    expect(Array.from(got!.data)).toEqual(Array.from(data))
    expect(got!.contentType).toBe('image/jpeg')
  })

  test('key tidak ada → null', async () => {
    expect(await photoStore.get('missing.png')).toBeNull()
  })

  test('put menimpa key yang sama', async () => {
    await photoStore.put('a.png', new Uint8Array([1]), 'image/png')
    await photoStore.put('a.png', new Uint8Array([2, 3]), 'image/webp')
    const got = await photoStore.get('a.png')
    expect(Array.from(got!.data)).toEqual([2, 3])
    expect(got!.contentType).toBe('image/webp')
  })

  test.each(['../x', 'a/b', '/etc/passwd', '..', '', 'a\\b', 'a b'])('key tidak aman %j ditolak', async (key) => {
    await expect(photoStore.put(key, new Uint8Array([1]), 'image/png')).rejects.toThrow()
    await expect(photoStore.get(key)).rejects.toThrow()
  })

  test.each(['../x', 'a/b', '/etc/passwd', ''])('PHOTO_STORE=blobs: key tidak aman %j ditolak sebelum backend dipanggil', async (key) => {
    process.env.PHOTO_STORE = 'blobs'
    await expect(photoStore.put(key, new Uint8Array([1]), 'image/png')).rejects.toThrow(/tidak valid/)
    await expect(photoStore.get(key)).rejects.toThrow(/tidak valid/)
  })
})

describe('photoStore.clear (filesystem)', () => {
  test('menghapus semua foto dan sidecar; folder belum ada tidak error', async () => {
    await photoStore.clear() // folder belum ada
    await photoStore.put('a.jpg', new Uint8Array([1]), 'image/jpeg')
    await photoStore.put('b.png', new Uint8Array([2]), 'image/png')
    await photoStore.clear()
    expect(await photoStore.get('a.jpg')).toBeNull()
    expect(await photoStore.get('b.png')).toBeNull()
    expect(fs.readdirSync(process.env.PHOTO_DIR!)).toEqual([])
  })
})
