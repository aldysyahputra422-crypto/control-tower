import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  PALETTE, StylizeError, isResourceError, posterize, stylizeErrorMessage, stylizePhoto, stylizePixels, type Px,
} from '@/lib/photo/stylize'

/** ImageData-like RGBA buffer dari fungsi (x, y) → abu-abu 0..255. */
function img(width: number, height: number, f: (x: number, y: number) => number): Px {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const v = f(x, y)
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255
    }
  }
  return { width, height, data }
}

const colours = (p: Px) => {
  const s = new Set<string>()
  for (let i = 0; i < p.data.length; i += 4) s.add(`${p.data[i]},${p.data[i + 1]},${p.data[i + 2]},${p.data[i + 3]}`)
  return s
}
const hex = (c: readonly number[]) => `${c[0]},${c[1]},${c[2]},255`
const PAL = [PALETTE.ink, PALETTE.mid, PALETTE.light] as const

describe('posterize', () => {
  test('gradasi penuh → tepat 3 warna palet', () => {
    const out = posterize(img(256, 4, (x) => x), [85, 170], PAL)
    expect(colours(out)).toEqual(new Set(PAL.map(hex)))
    expect(out.width).toBe(256)
    expect(out.height).toBe(4)
  })

  test('ambang dipakai apa adanya: < t1 tinta, < t2 tengah, sisanya terang', () => {
    const out = posterize(img(4, 1, (x) => [84, 85, 169, 170][x]), [85, 170], PAL)
    const px = (x: number) => Array.from(out.data.slice(x * 4, x * 4 + 3))
    expect(px(0)).toEqual([...PALETTE.ink])
    expect(px(1)).toEqual([...PALETTE.mid])
    expect(px(2)).toEqual([...PALETTE.mid])
    expect(px(3)).toEqual([...PALETTE.light])
  })

  test('pola garis gelap-di-terang (proksi huruf plat) tetap tajam', () => {
    // garis 2 px gelap (30) di latar terang (225), seperti goresan huruf plat
    const src = img(40, 10, (x) => (Math.floor(x / 2) % 2 === 0 ? 30 : 225))
    const out = posterize(src, [85, 170], PAL)
    for (let x = 0; x < 40; x++) {
      const want = Math.floor(x / 2) % 2 === 0 ? PALETTE.ink : PALETTE.light
      expect(Array.from(out.data.slice(x * 4, x * 4 + 3))).toEqual([...want])
    }
  })

  test('deterministik dan tidak mengubah input', () => {
    const src = img(32, 32, (x, y) => (x * 7 + y * 13) % 256)
    const copy = new Uint8ClampedArray(src.data)
    const a = posterize(src, [85, 170], PAL)
    const b = posterize(src, [85, 170], PAL)
    expect(Array.from(a.data)).toEqual(Array.from(b.data))
    expect(Array.from(src.data)).toEqual(Array.from(copy))
  })

  test('warna dijadikan abu-abu dulu (luma), alpha selalu 255', () => {
    const data = new Uint8ClampedArray([255, 0, 0, 10, 0, 255, 0, 128])
    const out = posterize({ width: 2, height: 1, data }, [85, 170], PAL)
    // merah murni luma ≈ 76 → tinta; hijau murni luma ≈ 150 → tengah
    expect(Array.from(out.data)).toEqual([...PALETTE.ink, 255, ...PALETTE.mid, 255])
  })
})

describe('stylizePixels (pipeline murni)', () => {
  test('foto redup berkontras rendah tetap jadi 3 nada + aksen bingkai', () => {
    // rentang asli hanya 100..140: tanpa peregangan kontras semuanya jadi satu nada
    const src = img(120, 80, (x, y) => 100 + ((x + y) % 41))
    const out = stylizePixels(src)
    const set = colours(out)
    for (const c of PAL) expect(set.has(hex(c))).toBe(true)
    expect(set.size).toBeLessThanOrEqual(4)
  })

  test('plat hitam huruf putih tetap terbaca setelah pipeline', () => {
    // plat: latar 25, huruf = garis vertikal 3 px bernilai 235, di foto 200×100
    const src = img(200, 100, (x, y) => {
      const inPlate = x >= 40 && x < 160 && y >= 30 && y < 70
      if (!inPlate) return 150
      return y >= 38 && y < 62 && (x - 46) % 8 < 3 && x >= 46 && x < 154 ? 235 : 25
    })
    const out = stylizePixels(src)
    const m = out.margin
    const at = (x: number, y: number) => {
      const i = ((y + m) * out.width + (x + m)) * 4
      return Array.from(out.data.slice(i, i + 3))
    }
    expect(at(47, 50)).toEqual([...PALETTE.light]) // goresan huruf
    expect(at(50, 50)).toEqual([...PALETTE.ink]) // celah antar goresan
    expect(at(100, 34)).toEqual([...PALETTE.ink]) // badan plat
  })

  test('deterministik', () => {
    const src = img(64, 48, (x, y) => (x * x + y * 3) % 256)
    expect(Array.from(stylizePixels(src).data)).toEqual(Array.from(stylizePixels(src).data))
  })
})

describe('stylizePhoto: pemetaan galat', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  test('gambar tak bisa dibaca (mis. HEIC di Chrome) → galat "unsupported"', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new DOMException('decode', 'InvalidStateError')))
    const err = await stylizePhoto(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/heic' })).catch((e) => e)
    expect(err).toBeInstanceOf(StylizeError)
    expect(err.code).toBe('unsupported')
    expect(stylizeErrorMessage(err)).toBe('Format foto tidak didukung, ambil ulang dengan kamera.')
  })

  test('browser tanpa createImageBitmap → "unsupported"', async () => {
    vi.stubGlobal('createImageBitmap', undefined)
    const err = await stylizePhoto(new Blob([new Uint8Array([1])], { type: 'image/jpeg' })).catch((e) => e)
    expect(err).toBeInstanceOf(StylizeError)
    expect(err.code).toBe('unsupported')
  })

  test('decode gagal karena memori (foto sangat besar) → "failed" = coba ambil ulang, bukan "format tidak didukung"', async () => {
    for (const e of [new RangeError('Array buffer allocation failed'), new DOMException('Out of memory', 'EncodingError'), new DOMException('x', 'QuotaExceededError')]) {
      vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(e))
      const err = await stylizePhoto(new Blob([new Uint8Array([1])], { type: 'image/jpeg' })).catch((x) => x)
      expect(err.code).toBe('failed')
      expect(stylizeErrorMessage(err)).toBe('Foto gagal diproses, coba ambil ulang.')
    }
    expect(isResourceError(new DOMException('The source image could not be decoded.', 'InvalidStateError'))).toBe(false)
  })

  test('galat lain → pesan umum, tanpa membocorkan detail teknis', () => {
    expect(stylizeErrorMessage(new Error('canvas exploded'))).toBe('Foto gagal diproses, coba ambil ulang.')
    expect(stylizeErrorMessage(new StylizeError('too_large'))).toBe('Foto gagal diproses, coba ambil ulang.')
  })
})
