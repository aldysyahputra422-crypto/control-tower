'use client'

import { useEffect, useRef } from 'react'
import { truckPhotoCaption } from '@/lib/tower-view'
import { TruckIllustration } from './TruckIllustration'

export type PhotoTarget = {
  plate: string
  caption: string
  /** null = data contoh tanpa foto → ilustrasi vektor truk dengan platnya. */
  truckKey: string | null
  docKey: string | null
}

const src = (key: string) => `/api/photos/${encodeURIComponent(key)}`

/**
 * Foto ukuran penuh (atau ilustrasi untuk data contoh) dalam dialog modal bawaan browser:
 * Esc menutup, halaman di belakang tidak bisa difokus (inert), fokus kembali ke thumbnail.
 */
export function PhotoModal({ photo, onClose }: { photo: PhotoTarget | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (photo && !d.open) d.showModal()
    if (!photo && d.open) d.close()
  }, [photo])

  return (
    <dialog
      ref={ref}
      aria-labelledby="photo-modal-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}
      className="m-auto w-[min(880px,calc(100vw-32px))] rounded-panel bg-card p-0 text-ink backdrop:bg-black/50"
    >
      {photo ? (
        <div className="p-5 md:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="photo-modal-title" className="text-[18px] font-medium">
                {photo.truckKey ? 'Foto truk' : 'Ilustrasi truk'} {photo.plate}
              </h2>
              <p className="mt-0.5 text-[13px] text-muted">{photo.caption}</p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => ref.current?.close()}
              className="inline-flex h-8 shrink-0 items-center rounded-control px-3 text-[13px] font-medium text-ink-2 ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Tutup
            </button>
          </div>
          <div className={`mt-4 grid gap-3 ${photo.docKey ? 'md:grid-cols-2' : ''}`}>
            {photo.truckKey ? (
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element -- foto privat lewat API, bukan aset statis */}
                <img
                  src={src(photo.truckKey)}
                  alt={`Foto truk dan plat nomor ${photo.plate}, ukuran penuh`}
                  className="mx-auto block max-h-[70vh] max-w-full object-contain"
                />
                <figcaption data-testid="photo-caption" className="mt-1.5 text-[12px] text-muted">{truckPhotoCaption(photo.truckKey)}</figcaption>
              </figure>
            ) : (
              <figure>
                <TruckIllustration plate={photo.plate} className="aspect-[7/5] max-h-[70vh] w-full rounded-card" />
                <figcaption className="mt-1.5 text-[12px] text-muted">Data contoh tanpa foto: ilustrasi dengan plat nomornya</figcaption>
              </figure>
            )}
            {photo.docKey ? (
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element -- foto privat lewat API */}
                <img
                  src={src(photo.docKey)}
                  alt={`Foto dokumen surat jalan truk ${photo.plate}`}
                  className="max-h-[70vh] w-full rounded-card bg-raised object-contain"
                />
                <figcaption className="mt-1.5 text-[12px] text-muted">Dokumen surat jalan</figcaption>
              </figure>
            ) : null}
          </div>
        </div>
      ) : null}
    </dialog>
  )
}
