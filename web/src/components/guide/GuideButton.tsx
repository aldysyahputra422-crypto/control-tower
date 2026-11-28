'use client'

import { BookOpen } from 'lucide-react'
import { preloadTour, startTour } from './GuidedTour'

/** Tombol kecil "Cara membaca" di strip atas: memutar ulang tur dari langkah 1. */
export function GuideButton() {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onPointerEnter={preloadTour}
      onFocus={preloadTour}
      onClick={() => void startTour()}
      className="inline-flex h-8 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-ink ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <BookOpen aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
      Cara membaca
    </button>
  )
}
