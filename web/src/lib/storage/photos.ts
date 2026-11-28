import fs from 'node:fs/promises'
import path from 'node:path'

export type StoredPhoto = { data: Uint8Array; contentType: string }
export interface PhotoStore {
  put(key: string, data: Uint8Array, contentType: string): Promise<void>
  get(key: string): Promise<StoredPhoto | null>
  /** Hapus semua foto di store aktif (reset demo harian). */
  clear(): Promise<void>
}

const SAFE_KEY = /^[A-Za-z0-9._-]+$/

function assertSafeKey(key: string): void {
  // '.' dan '..' lolos regex tetapi berbahaya sebagai nama path.
  if (!SAFE_KEY.test(key) || key === '.' || key === '..' || key.includes('..')) {
    throw new Error(`Kunci foto tidak valid: ${JSON.stringify(key)}`)
  }
}

/**
 * Filesystem: byte di `<dir>/<key>`, contentType di sidecar `<dir>/<key>.json` ({"contentType": "..."}).
 * dir = env PHOTO_DIR, default `<cwd>/.data/photos`. Env dibaca saat dipanggil.
 */
const fsStore: PhotoStore = {
  async put(key, data, contentType) {
    assertSafeKey(key)
    const dir = process.env.PHOTO_DIR || path.join(process.cwd(), '.data', 'photos')
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, key), data)
    await fs.writeFile(path.join(dir, `${key}.json`), JSON.stringify({ contentType }))
  },
  async get(key) {
    assertSafeKey(key)
    const dir = process.env.PHOTO_DIR || path.join(process.cwd(), '.data', 'photos')
    try {
      const buf = await fs.readFile(path.join(dir, key))
      let contentType = 'application/octet-stream'
      try {
        const meta = JSON.parse(await fs.readFile(path.join(dir, `${key}.json`), 'utf8'))
        if (typeof meta.contentType === 'string') contentType = meta.contentType
      } catch { /* sidecar hilang: pakai default */ }
      return { data: new Uint8Array(buf), contentType }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw e
    }
  },
  async clear() {
    const dir = process.env.PHOTO_DIR || path.join(process.cwd(), '.data', 'photos')
    let names: string[]
    try {
      names = await fs.readdir(dir)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return
      throw e
    }
    await Promise.all(names.map((n) => fs.rm(path.join(dir, n), { recursive: true, force: true })))
  },
}

/** Netlify Blobs: store 'photos', blob = byte, metadata.contentType. */
const blobStore: PhotoStore = {
  async put(key, data, contentType) {
    const { getStore } = await import('@netlify/blobs')
    const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
    await getStore('photos').set(key, ab, { metadata: { contentType } })
  },
  async get(key) {
    const { getStore } = await import('@netlify/blobs')
    const r = await getStore('photos').getWithMetadata(key, { type: 'arrayBuffer' })
    if (!r) return null
    const contentType = typeof r.metadata?.contentType === 'string' ? r.metadata.contentType : 'application/octet-stream'
    return { data: new Uint8Array(r.data), contentType }
  },
  async clear() {
    const { getStore } = await import('@netlify/blobs')
    const store = getStore('photos')
    for await (const page of store.list({ paginate: true })) {
      await Promise.all(page.blobs.map((b) => store.delete(b.key)))
    }
  },
}

/** Backend dipilih per panggilan: PHOTO_STORE=blobs → Netlify Blobs, selain itu filesystem. */
export const photoStore: PhotoStore = {
  async put(k, d, c) {
    assertSafeKey(k)
    return (process.env.PHOTO_STORE === 'blobs' ? blobStore : fsStore).put(k, d, c)
  },
  async get(k) {
    assertSafeKey(k)
    return (process.env.PHOTO_STORE === 'blobs' ? blobStore : fsStore).get(k)
  },
  async clear() {
    return (process.env.PHOTO_STORE === 'blobs' ? blobStore : fsStore).clear()
  },
}
