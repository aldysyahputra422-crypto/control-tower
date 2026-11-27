/**
 * Foto sopir → gambar 3 nada bergaya ilustrasi vektor, dikerjakan di browser SEBELUM diunggah (spec §9).
 *
 * Foto plat bisa ikut menangkap wajah sopir. Resolusi rendah (sisi terpanjang 720 px) + 3 nada
 * + filter mayoritas membuang sebagian besar detail wajah (gradasi kulit, mata, tekstur), sementara
 * huruf plat yang kontrasnya tinggi tetap tajam. Ini MENGURANGI risiko, bukan anonimisasi sempurna:
 * wajah yang besar dan dekat kamera masih bisa dikenali bentuknya.
 *
 * Langkah piksel di bawah murni (tanpa DOM) supaya bisa diuji di Node; `stylizePhoto` adalah
 * pembungkus browser (decode → perkecil → piksel → PNG).
 */

export type Rgb = readonly [number, number, number]
/** Bentuk minimal ImageData (bisa dibuat di Node untuk uji). */
export type Px = { width: number; height: number; data: Uint8ClampedArray }
export type Palette3 = readonly [Rgb, Rgb, Rgb]

/** Palet graphite dari globals.css: tinta, abu tengah, terang. Lime hanya untuk tanda sudut bingkai. */
export const PALETTE = {
  ink: [0x16, 0x18, 0x1b] as Rgb,
  mid: [0x9a, 0xa0, 0xa6] as Rgb,
  light: [0xf3, 0xf4, 0xf5] as Rgb,
  accent: [0xd4, 0xf3, 0x6b] as Rgb,
}

/**
 * Ambang setelah peregangan kontras (0..255): < t1 tinta, < t2 abu tengah, sisanya terang.
 * Dipilih dengan melihat hasil (lihat laporan Task 12c): t1 rendah supaya hanya bayangan
 * benar-benar gelap (badan plat hitam, ban, celah) yang jadi tinta dan wajah tidak "berlubang";
 * t2 cukup tinggi supaya huruf putih plat dan langit terang terpisah tegas dari kulit/badan truk.
 */
export const DEFAULT_THRESHOLDS: readonly [number, number] = [78, 172]
/**
 * Sisi terpanjang 720 px: pada foto truk biasa (plat ±1/5 lebar bingkai) huruf plat masih ±12–18 px
 * tingginya — cukup tajam untuk dibaca — sementara wajah di latar jadi hanya puluhan piksel.
 */
export const MAX_SIDE = 720
/** Lebar bingkai tinta di sekeliling gambar; aksen lime hanya di bingkai ini, tidak pernah di atas isi. */
export const FRAME = 6
export const MAX_OUTPUT_BYTES = 1.5 * 1024 * 1024

export type StylizeCode = 'unsupported' | 'failed' | 'too_large'
export class StylizeError extends Error {
  constructor(public readonly code: StylizeCode, cause?: unknown) {
    super(`stylize: ${code}`, cause === undefined ? undefined : { cause })
    this.name = 'StylizeError'
  }
}

/** Pesan untuk sopir (bahasa awam). Detail teknis tidak ditampilkan. */
export function stylizeErrorMessage(e: unknown): string {
  if (e instanceof StylizeError && e.code === 'unsupported') return 'Format foto tidak didukung, ambil ulang dengan kamera.'
  return 'Foto gagal diproses, coba ambil ulang.'
}

/**
 * Gagal decode karena memori/sumber daya (foto 48 MP di HP murah), bukan karena formatnya:
 * RangeError, QuotaExceededError/NotReadableError/EncodingError dengan kata memori, atau pesan "memory"/"allocat".
 * Ini dipetakan ke 'failed' ("coba ambil ulang"), bukan 'unsupported' ("format tidak didukung").
 */
export function isResourceError(e: unknown): boolean {
  if (e instanceof RangeError) return true
  const name = typeof e === 'object' && e !== null && 'name' in e ? String((e as { name: unknown }).name) : ''
  const msg = typeof e === 'object' && e !== null && 'message' in e ? String((e as { message: unknown }).message) : ''
  if (name === 'QuotaExceededError') return true
  return /out of memory|memory|allocat|too large|exceeds/i.test(msg)
}

// ---------------------------------------------------------------- langkah piksel (murni)

/** Luma Rec.601 dalam bilangan bulat: (77R + 150G + 29B) / 256. */
export function toGray(img: Px): Uint8Array {
  const n = img.width * img.height
  const g = new Uint8Array(n)
  const d = img.data
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (77 * d[j] + 150 * d[j + 1] + 29 * d[j + 2]) >> 8
  return g
}

/** Regangkan kontras: persentil `lo`..`hi` dipetakan ke 0..255. Gambar datar dibiarkan. */
export function stretchGray(gray: Uint8Array, lo = 0.02, hi = 0.98): Uint8Array {
  const hist = new Uint32Array(256)
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++
  const pct = (p: number) => {
    const target = p * gray.length
    let acc = 0
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > target) return v }
    return 255
  }
  const a = pct(lo)
  const b = pct(hi)
  if (b - a < 8) return gray.slice()
  const out = new Uint8Array(gray.length)
  const k = 255 / (b - a)
  for (let i = 0; i < gray.length; i++) out[i] = Math.max(0, Math.min(255, Math.round((gray[i] - a) * k)))
  return out
}

/** Abu-abu → level 0 (tinta) / 1 (tengah) / 2 (terang). */
export function quantize(gray: Uint8Array, [t1, t2]: readonly [number, number]): Uint8Array {
  const out = new Uint8Array(gray.length)
  for (let i = 0; i < gray.length; i++) out[i] = gray[i] < t1 ? 0 : gray[i] < t2 ? 1 : 2
  return out
}

/** Median 3×3 pada abu-abu: meredam derau sensor tanpa mengaburkan tepi. */
export function median3(gray: Uint8Array, w: number, h: number): Uint8Array {
  const out = gray.slice()
  const win = new Uint8Array(9)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let k = 0
      for (let dy = -1; dy <= 1; dy++) {
        const row = (y + dy) * w + x
        win[k++] = gray[row - 1]; win[k++] = gray[row]; win[k++] = gray[row + 1]
      }
      win.sort()
      out[y * w + x] = win[4]
    }
  }
  return out
}

/**
 * Filter mayoritas 3×3: piksel diganti bila ≥ `need` dari 8 tetangganya sepakat pada satu level lain.
 * Hanya piksel yang `mask`-nya 1 (atau semua bila tanpa mask) yang boleh berubah.
 * Hasilnya bidang rata seperti ilustrasi vektor, tanpa bintik.
 */
export function majority(levels: Uint8Array, w: number, h: number, need = 5, mask?: Uint8Array): Uint8Array {
  const out = levels.slice()
  const c = new Uint8Array(3)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (mask && !mask[y * w + x]) continue
      c[0] = 0; c[1] = 0; c[2] = 0
      for (let dy = -1; dy <= 1; dy++) {
        const row = (y + dy) * w
        for (let dx = -1; dx <= 1; dx++) if (dx || dy) c[levels[row + x + dx]]++
      }
      const self = levels[y * w + x]
      for (let l = 0; l < 3; l++) if (l !== self && c[l] >= need) { out[y * w + x] = l; break }
    }
  }
  return out
}

function paint(levels: Uint8Array, w: number, h: number, palette: Palette3, margin = 0): Px {
  const W = w + margin * 2
  const H = h + margin * 2
  const data = new Uint8ClampedArray(W * H * 4)
  if (margin) {
    const [r, g, b] = PALETTE.ink
    for (let j = 0; j < data.length; j += 4) { data[j] = r; data[j + 1] = g; data[j + 2] = b; data[j + 3] = 255 }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = palette[levels[y * w + x]]
      const j = ((y + margin) * W + (x + margin)) * 4
      data[j] = c[0]; data[j + 1] = c[1]; data[j + 2] = c[2]; data[j + 3] = 255
    }
  }
  return { width: W, height: H, data }
}

/** Tanda sudut lime (bentuk L) di dalam bingkai: kiri-atas dan kanan-bawah. */
function cornerMarks(px: Px, margin: number) {
  const len = Math.max(24, Math.round(Math.min(px.width, px.height) * 0.08))
  const [r, g, b] = PALETTE.accent
  const fill = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const j = (y * px.width + x) * 4
        px.data[j] = r; px.data[j + 1] = g; px.data[j + 2] = b
      }
    }
  }
  fill(0, 0, len, margin); fill(0, 0, margin, len)
  fill(px.width - len, px.height - margin, len, margin); fill(px.width - margin, px.height - len, margin, len)
}

/**
 * Langkah murni yang diminta spec: abu-abu (luma) → 3 level menurut ambang → warna palet.
 * Tidak mengubah input; alpha keluaran selalu 255.
 */
export function posterize(img: Px, thresholds: readonly [number, number], palette: Palette3): Px {
  return paint(quantize(toGray(img), thresholds), img.width, img.height, palette)
}

export type StylizeOptions = { thresholds?: readonly [number, number]; frame?: boolean }

/**
 * Lebar pita "ragu" di sekitar tiap ambang. Bintik muncul karena derau mendorong gradasi halus
 * (kulit, cat kabin) bolak-balik melewati ambang. Huruf plat justru jauh dari ambang (hitam pekat vs
 * putih), jadi penghalusan hanya dikenakan pada piksel di pita ini: bidang jadi rata, goresan tipis
 * huruf plat yang jauh dari kamera (±1,5 px) tidak ikut terhapus.
 */
export const UNSURE_BAND = 30

/**
 * Pipeline piksel lengkap: abu-abu → regang kontras → (median, hanya piksel ragu) → 3 level
 * → filter mayoritas 2× (hanya piksel ragu) → palet + bingkai.
 */
export function stylizePixels(img: Px, opts: StylizeOptions = {}): Px & { margin: number } {
  const { thresholds = DEFAULT_THRESHOLDS, frame = true } = opts
  const { width: w, height: h } = img
  const g = stretchGray(toGray(img))
  const med = median3(g, w, h)
  const unsure = new Uint8Array(g.length)
  const mixed = new Uint8Array(g.length)
  for (let i = 0; i < g.length; i++) {
    const d = Math.min(Math.abs(g[i] - thresholds[0]), Math.abs(g[i] - thresholds[1]))
    unsure[i] = d <= UNSURE_BAND ? 1 : 0
    mixed[i] = unsure[i] ? med[i] : g[i]
  }
  const q = quantize(mixed, thresholds)
  const levels = majority(majority(q, w, h, 5, unsure), w, h, 5, unsure)
  const margin = frame ? FRAME : 0
  const out = paint(levels, w, h, [PALETTE.ink, PALETTE.mid, PALETTE.light], margin)
  if (frame) cornerMarks(out, margin)
  return { ...out, margin }
}

// ---------------------------------------------------------------- pembungkus browser

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  return c
}

function ctx2d(c: AnyCanvas) {
  const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!ctx) throw new StylizeError('failed')
  return ctx
}

function toPng(c: AnyCanvas): Promise<Blob> {
  // PNG, bukan WebP lossy: kompresi lossy menambah warna pinggiran di antara 3 nada dan membuat garis kotor.
  // Gambar 3 warna di PNG sudah kecil (±50–150 KB di 720 px).
  if ('convertToBlob' in c) return c.convertToBlob({ type: 'image/png' })
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new StylizeError('failed'))), 'image/png'))
}

/**
 * Ubah foto jadi gambar 3 nada PNG. Melempar `StylizeError`:
 * 'unsupported' bila browser tidak bisa membaca berkasnya (mis. HEIC di Chrome), selain itu 'failed'/'too_large'.
 * Pemanggil TIDAK boleh mengunggah foto asli bila fungsi ini gagal.
 */
export async function stylizePhoto(file: Blob, opts: StylizeOptions & { maxSide?: number } = {}): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') throw new StylizeError('unsupported')
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (e) {
    throw new StylizeError(isResourceError(e) ? 'failed' : 'unsupported', e)
  }
  try {
    const scale = Math.min(1, (opts.maxSide ?? MAX_SIDE) / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const src = makeCanvas(w, h)
    const sctx = ctx2d(src)
    sctx.imageSmoothingEnabled = true
    sctx.imageSmoothingQuality = 'high'
    sctx.drawImage(bmp, 0, 0, w, h)
    const out = stylizePixels(sctx.getImageData(0, 0, w, h), opts)
    const dst = makeCanvas(out.width, out.height)
    ctx2d(dst).putImageData(new ImageData(new Uint8ClampedArray(out.data), out.width, out.height), 0, 0)
    const blob = await toPng(dst)
    if (blob.size > MAX_OUTPUT_BYTES) throw new StylizeError('too_large')
    return blob
  } catch (e) {
    throw e instanceof StylizeError ? e : new StylizeError('failed', e)
  } finally {
    bmp.close()
  }
}
