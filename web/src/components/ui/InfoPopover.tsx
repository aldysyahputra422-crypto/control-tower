'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

type Props = {
  /** Nama tombol untuk pembaca layar, mis. "Penjelasan: Matriks FEFO". */
  label: string
  /** Judul popover (juga nama dialog), mis. "Apa itu FEFO?". */
  title: string
  children: ReactNode
  /** Sisi tempel panel terhadap tombol. */
  align?: 'start' | 'end'
  className?: string
}

const VIEWPORT_GAP = 12

/**
 * Tombol "?" kecil + penjelasan istilah dalam bahasa awam (§10.5).
 * Enter/Spasi membuka (tombol asli), Esc/klik di luar menutup, fokus kembali ke tombol.
 */
export function InfoPopover({ label, title, children, align = 'start', className = '' }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // geser horizontal (px) agar panel tidak keluar layar di HP; dihitung ulang tiap kali dibuka
  const [shift, setShift] = useState(0)

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false)
    setShift(0)
    if (returnFocus) btn.current?.focus()
  }, [])

  useLayoutEffect(() => {
    if (!open || !panel.current) return
    const r = panel.current.getBoundingClientRect()
    const vw = document.documentElement.clientWidth
    const left = r.left - shift
    const right = r.right - shift
    let dx = 0
    if (right > vw - VIEWPORT_GAP) dx = vw - VIEWPORT_GAP - right
    if (left + dx < VIEWPORT_GAP) dx = VIEWPORT_GAP - left
    if (dx !== shift) setShift(dx)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close(true)
      }
    }
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open, close])

  return (
    <span
      ref={wrap}
      className={`relative inline-flex ${className}`}
      onBlur={(e) => {
        if (open && !wrap.current?.contains(e.relatedTarget as Node | null)) close(false)
      }}
    >
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        className={`grid size-6 shrink-0 place-items-center rounded-control text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
          open ? 'bg-ink text-white' : 'bg-card text-ink-2 ring-1 ring-hairline-strong ring-inset hover:bg-raised hover:text-ink'
        }`}
      >
        <span aria-hidden>?</span>
      </button>
      {open ? (
        <div
          ref={panel}
          id={`${id}-panel`}
          role="dialog"
          aria-labelledby={`${id}-title`}
          tabIndex={-1}
          data-info-panel
          style={shift ? { transform: `translateX(${shift}px)` } : undefined}
          className={`absolute top-full z-40 mt-2 w-[min(340px,calc(100vw-32px))] rounded-card bg-ink p-4 text-left text-white shadow-[0_12px_32px_-12px_rgba(0,0,0,0.35)] outline-none ${
            align === 'end' ? 'right-0' : 'left-0'
          }`}
        >
          <p id={`${id}-title`} className="text-[14px] font-medium">{title}</p>
          <div className="mt-1.5 space-y-2 text-[13px] leading-snug text-white/80">{children}</div>
          <p className="mt-3 text-[11px] text-white/50">Tekan Esc untuk menutup</p>
        </div>
      ) : null}
    </span>
  )
}
