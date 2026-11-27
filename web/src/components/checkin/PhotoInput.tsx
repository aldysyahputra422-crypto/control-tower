'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { PHOTO_MAX_BYTES, PHOTO_RAW_MAX_BYTES } from '@/lib/domain/constants'
import { stylizeErrorMessage, stylizePhoto } from '@/lib/photo/stylize'

export type PhotoValue = File | null

const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

const RAW_TOO_BIG = `Foto terlalu besar (maks. ${Math.round(PHOTO_RAW_MAX_BYTES / 1024 / 1024)} MB).`

const PRIVACY_NOTE = 'Foto diubah jadi gambar 3 warna sebelum dikirim. Foto asli tidak keluar dari HP Anda.'

/**
 * Input foto: kamera belakang langsung terbuka di HP (bisa pilih galeri).
 * Foto diubah jadi gambar 3 nada di browser (spec §9) dan HANYA hasil itu yang diserahkan ke form;
 * bila pengubahan gagal, foto asli tidak pernah dipakai — sopir diminta mengambil ulang.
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
  // pengaman masuk-ulang: input dinonaktifkan selama proses, tapi event change bisa sudah antre
  const working = useRef(false)
  const [localError, setLocalError] = useState<string | null>(null)
  // URL pratinjau dibuat saat file dipilih; hanya dipakai bila masih file yang sama dengan `value`
  const [preview, setPreview] = useState<{ file: File; url: string; broken: boolean } | null>(null)
  const lastUrl = useRef<string | null>(null)
  useEffect(() => () => { if (lastUrl.current) URL.revokeObjectURL(lastUrl.current) }, [])
  const url = preview && preview.file === value && !preview.broken ? preview.url : null

  async function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = '' // agar memilih file yang sama lagi tetap memicu change
    if (!f || working.current) return
    setLocalError(null)
    if (f.type && !f.type.startsWith('image/')) { setLocalError('File harus berupa foto (JPG, PNG, atau HEIC).'); return }
    // batas pengaman untuk file mentah (sebelum diperkecil); batas 5 MB berlaku untuk file yang benar-benar diunggah
    if (f.size > PHOTO_RAW_MAX_BYTES) { setLocalError(RAW_TOO_BIG); return }
    working.current = true
    setBusy(true); onBusy(true)
    try {
      let out: File
      try {
        const blob = await stylizePhoto(f)
        out = new File([blob], `${id}.png`, { type: blob.type || 'image/png', lastModified: Date.now() })
      } catch (err) {
        setLocalError(stylizeErrorMessage(err))
        return
      }
      if (out.size > PHOTO_MAX_BYTES) { setLocalError('Ukuran foto maksimal 5 MB.'); return }
      if (lastUrl.current) URL.revokeObjectURL(lastUrl.current)
      const u = URL.createObjectURL(out)
      lastUrl.current = u
      setPreview({ file: out, url: u, broken: false })
      onChange(out)
    } finally { working.current = false; setBusy(false); onBusy(false) }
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
        disabled={busy} aria-busy={busy || undefined}
        aria-labelledby={labelId} aria-invalid={shown ? true : undefined} aria-describedby={errId}
        onChange={handle}
      />
      <label
        htmlFor={id}
        aria-disabled={busy || undefined}
        className={`mt-2 block overflow-hidden ${busy ? 'cursor-wait' : 'cursor-pointer'} rounded-2xl bg-card-muted ring-inset transition-colors hover:bg-[#EFEFF1] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${shown ? 'ring-1 ring-merah' : 'ring-1 ring-black/[0.06]'}`}
      >
        {value && url ? (
          <span className="block px-3 pt-3">
            {/* bingkai tinta + tanda sudut lime sudah ada di gambar; jangan dipotong sudut membulat */}
            {/* eslint-disable-next-line @next/next/no-img-element -- blob URL lokal */}
            <img
              src={url} alt={previewAlt}
              onError={() => setPreview((p) => (p ? { ...p, broken: true } : p))}
              className={`mx-auto block max-h-[240px] max-w-full object-contain transition-opacity ${busy ? 'opacity-40' : ''}`}
            />
          </span>
        ) : null}
        <span className="flex min-h-[76px] items-center gap-4 p-3">
          {value && url ? null : (
            <span aria-hidden className="grid size-[52px] shrink-0 place-items-center rounded-xl bg-card text-neutral-400 ring-1 ring-black/[0.06]">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
                <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.2-2h6.6l1.2 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
                <circle cx="12" cy="13" r="3.25" />
              </svg>
            </span>
          )}
          <span className="min-w-0 flex-1">
            {busy ? (
              <span className="block text-[15px] text-ink">Mengubah foto…</span>
            ) : value ? (
              <>
                <span className="block text-[15px] text-ink">Foto siap dikirim</span>
                <span className="block truncate text-[13px] text-neutral-500 tabular-nums">{fmtSize(value.size)} · ketuk untuk ganti</span>
              </>
            ) : (
              <>
                <span className="block text-[15px] text-ink">Ambil foto</span>
                <span className="block text-[13px] text-neutral-500">{hint ?? `Kamera atau galeri, maks. ${Math.round(PHOTO_RAW_MAX_BYTES / 1024 / 1024)} MB`}</span>
              </>
            )}
          </span>
        </span>
      </label>
      {value && url ? <p className="mt-1.5 text-[13px] leading-snug text-neutral-600">{PRIVACY_NOTE}</p> : null}
      <p id={errId} aria-live="polite" className={`text-[14px] text-merah ${shown ? 'mt-1.5' : ''}`}>{shown ?? ''}</p>
    </div>
  )
}
