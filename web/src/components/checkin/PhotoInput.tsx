'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { PHOTO_MAX_BYTES, PHOTO_RAW_MAX_BYTES } from '@/lib/domain/constants'

export type PhotoValue = File | null

const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

async function compress(file: File): Promise<File> {
  try {
    const { default: imageCompression } = await import('browser-image-compression')
    const out = await imageCompression(file, {
      maxWidthOrHeight: 1600, initialQuality: 0.8, maxSizeMB: 1.5, useWebWorker: true,
    })
    // pertahankan nama asli; library bisa mengembalikan Blob bernama kosong
    return new File([out], file.name, { type: out.type || file.type, lastModified: Date.now() })
  } catch {
    return file // mis. HEIC di browser non-Safari → kirim file asli
  }
}

/**
 * Input foto: kamera belakang langsung terbuka di HP (bisa pilih galeri),
 * dikompres di browser sebelum diunggah, dengan pratinjau thumbnail.
 */
export function PhotoInput({
  id, label, hint, value, onChange, onBusy, error, previewAlt,
}: {
  id: string
  label: string
  hint?: string
  value: PhotoValue
  onChange: (f: PhotoValue) => void
  onBusy: (busy: boolean) => void
  error?: string
  previewAlt: string
}) {
  const labelId = useId()
  const errId = `${id}-error`
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  // URL pratinjau dibuat saat file dipilih; hanya dipakai bila masih file yang sama dengan `value`
  const [preview, setPreview] = useState<{ file: File; url: string; broken: boolean } | null>(null)
  const lastUrl = useRef<string | null>(null)
  useEffect(() => () => { if (lastUrl.current) URL.revokeObjectURL(lastUrl.current) }, [])
  const url = preview && preview.file === value && !preview.broken ? preview.url : null

  async function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = '' // agar memilih file yang sama lagi tetap memicu change
    if (!f) return
    setLocalError(null)
    if (f.type && !f.type.startsWith('image/')) { setLocalError('File harus berupa foto (JPG, PNG, atau HEIC).'); return }
    // batas pengaman untuk file mentah; batas 5 MB berlaku untuk file yang benar-benar diunggah
    if (f.size > PHOTO_RAW_MAX_BYTES) { setLocalError('Ukuran foto maksimal 5 MB.'); return }
    setBusy(true); onBusy(true)
    try {
      const out = await compress(f) // kompres dulu: foto kamera HP sering > 5 MB
      if (out.size > PHOTO_MAX_BYTES) { setLocalError('Ukuran foto maksimal 5 MB.'); return }
      if (lastUrl.current) URL.revokeObjectURL(lastUrl.current)
      const u = URL.createObjectURL(out)
      lastUrl.current = u
      setPreview({ file: out, url: u, broken: false })
      onChange(out)
    } finally { setBusy(false); onBusy(false) }
  }

  const shown = localError ?? error

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label id={labelId} htmlFor={id} className="text-[14px] font-medium text-ink">{label}</label>
        {value && !busy && (
          <button type="button" onClick={() => onChange(null)} className="-my-2 py-2 text-[14px] text-neutral-500 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ink rounded">
            Hapus
          </button>
        )}
      </div>
      <input
        id={id} type="file" accept="image/*" capture="environment" className="peer sr-only"
        aria-labelledby={labelId} aria-invalid={shown ? true : undefined} aria-describedby={errId}
        onChange={handle}
      />
      <label
        htmlFor={id}
        className={`mt-2 flex min-h-[76px] cursor-pointer items-center gap-4 rounded-2xl bg-card-muted p-3 ring-inset transition-colors hover:bg-[#EFEFF1] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${shown ? 'ring-1 ring-merah' : 'ring-1 ring-black/[0.06]'}`}
      >
        {value && url ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob URL lokal
          <img src={url} alt={previewAlt} onError={() => setPreview((p) => (p ? { ...p, broken: true } : p))} className="size-[52px] shrink-0 rounded-xl object-cover" />
        ) : (
          <span aria-hidden className="grid size-[52px] shrink-0 place-items-center rounded-xl bg-card text-neutral-400 ring-1 ring-black/[0.06]">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
              <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.2-2h6.6l1.2 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
              <circle cx="12" cy="13" r="3.25" />
            </svg>
          </span>
        )}
        <span className="min-w-0 flex-1">
          {busy ? (
            <span className="block text-[15px] text-ink">Memproses foto…</span>
          ) : value ? (
            <>
              <span className="block text-[15px] text-ink">Foto siap dikirim</span>
              <span className="block truncate text-[13px] text-neutral-500 tabular-nums">{fmtSize(value.size)} · ketuk untuk ganti</span>
            </>
          ) : (
            <>
              <span className="block text-[15px] text-ink">Ambil foto</span>
              <span className="block text-[13px] text-neutral-500">{hint ?? 'Kamera atau galeri, maks. 5 MB'}</span>
            </>
          )}
        </span>
      </label>
      <p id={errId} aria-live="polite" className={`text-[14px] text-merah ${shown ? 'mt-1.5' : ''}`}>{shown ?? ''}</p>
    </div>
  )
}
