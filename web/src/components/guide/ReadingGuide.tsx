'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { StatusSwatch } from '@/components/ui/StatusSwatch'
import { GUIDE_STEPS, STATUS_LEGEND, TEMP_LEGEND } from '@/lib/tower-view'
import { releaseGuideHide, setGuideOpen, takeGuideFocus, useGuideOpen } from './guide-store'

export const GUIDE_ID = 'cara-membaca'
export const GUIDE_TOGGLE_ID = 'cara-membaca-buka'

/**
 * Panel "Cara membaca dasbor ini" (§10.5): 5 langkah pendek + satu legenda global.
 * Terbuka pada kunjungan pertama; status tutup diingat di localStorage; dibuka lagi dari tombol "Cara membaca".
 */
export function ReadingGuide() {
  const open = useGuideOpen()
  // status klien sudah dirender → gaya penyembunyi sebelum-hidrasi tidak diperlukan lagi
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // render hidrasi memakai snapshot server (terbuka); gaya penyembunyi dilepas hanya bila klien juga terbuka
    if (open) releaseGuideHide()
    // dibuka lagi dari tombol "Cara membaca": gulir ke panel dan pindahkan fokus ke judulnya
    if (open && takeGuideFocus() && title.current) {
      title.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
      title.current.focus({ preventScroll: true })
    }
  }, [open])
  if (!open) return null
  return (
    <section
      id={GUIDE_ID}
      aria-labelledby="guide-title"
      className="mt-6 rounded-panel bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] md:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 ref={title} id="guide-title" tabIndex={-1} className="text-[16px] leading-6 font-medium text-ink outline-none">
            Cara membaca dasbor ini
          </h2>
          <p className="mt-0.5 text-[13px] leading-5 text-ink-2">5 langkah singkat. Tombol ? di tiap kartu menjelaskan istilahnya.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setGuideOpen(false)
            requestAnimationFrame(() => document.getElementById(GUIDE_TOGGLE_ID)?.focus())
          }}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control px-2.5 text-[13px] font-medium text-ink-2 ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <X aria-hidden size={16} strokeWidth={1.5} />
          Tutup panduan
        </button>
      </div>

      <ol className="mt-4 grid gap-x-6 gap-y-3 md:grid-cols-2 xl:grid-cols-5">
        {GUIDE_STEPS.map((s, i) => (
          <li key={s.lead} className="grid grid-cols-[24px_minmax(0,1fr)] gap-2.5 text-[14px] leading-5 text-ink-2">
            <span aria-hidden className="grid size-6 place-items-center rounded-control text-[12px] font-medium text-ink tabular-nums ring-1 ring-hairline-strong ring-inset">
              {i + 1}
            </span>
            <p>
              <span className="font-medium text-ink">{s.lead}:</span> {s.text}
              {s.link ? (
                <>
                  {' '}
                  <Link href={s.link.href} className="font-medium text-ink underline decoration-ink/25 underline-offset-[3px] hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-sm">
                    {s.link.label}
                  </Link>
                  .
                </>
              ) : null}
            </p>
          </li>
        ))}
      </ol>

      <div className="mt-5 flex flex-col gap-2 border-t border-hairline pt-4 text-[13px] leading-5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-8">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Arti status stok">
          <span className="text-muted">Status stok:</span>
          {STATUS_LEGEND.map((l) => (
            <span key={l.status} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <StatusSwatch s={l.status} />
              <span className="font-medium text-ink">{l.word}</span>
              <span className="text-ink-2">{l.meaning}</span>
            </span>
          ))}
        </p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Arti status suhu">
          <span className="text-muted">Suhu:</span>
          {TEMP_LEGEND.map((l) => (
            <span key={l.word} className="whitespace-nowrap">
              <span className="font-medium text-ink">{l.word}</span> <span className="text-ink-2">{l.meaning}</span>
            </span>
          ))}
        </p>
      </div>
    </section>
  )
}
