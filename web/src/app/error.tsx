'use client'

import { useEffect } from 'react'

/** Batas error halaman: pesan jelas + coba lagi. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-[520px] flex-col items-start justify-center gap-4 px-6">
      <span aria-hidden className="size-3 rounded-[3px] bg-lime" />
      <h1 className="text-[28px] leading-tight font-light tracking-[-0.02em] text-ink">Data dasbor gagal dimuat</h1>
      <p className="text-[15px] leading-snug text-neutral-600">
        Koneksi ke database sedang bermasalah. Angka tidak ditampilkan agar tidak menyesatkan.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[14px] font-medium text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Coba lagi
      </button>
    </main>
  )
}
