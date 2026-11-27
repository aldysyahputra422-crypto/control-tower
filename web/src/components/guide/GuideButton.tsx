'use client'

import { BookOpen } from 'lucide-react'
import { openGuideAndFocus, useGuideOpen } from './guide-store'
import { GUIDE_ID, GUIDE_TOGGLE_ID } from './ReadingGuide'

/** Tombol kecil "Cara membaca" di strip atas: membuka lagi panel panduan dan memindahkan fokus ke sana. */
export function GuideButton() {
  const open = useGuideOpen()
  return (
    <button
      id={GUIDE_TOGGLE_ID}
      type="button"
      aria-controls={open ? GUIDE_ID : undefined}
      aria-expanded={open}
      onClick={openGuideAndFocus}
      className="inline-flex h-8 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-ink ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <BookOpen aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
      Cara membaca
    </button>
  )
}
