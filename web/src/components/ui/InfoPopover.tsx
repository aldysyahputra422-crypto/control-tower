'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

type Props = {
  /** Nama tombol untuk pembaca layar, mis. "Penjelasan: Rak FEFO". */
  label: string
  /** Judul popover (juga nama dialog), mis. "Apa itu FEFO?". */
  title: string
  children: ReactNode
  /** Sisi tempel panel terhadap tombol. */
  align?: 'start' | 'end'
  className?: string
}

const VIEWPORT_GAP = 12
/** Jeda sebelum terbuka saat kursor/fokus singgah, dan sebelum tertutup saat kursor pergi. */
const OPEN_DELAY_MS = 200
const CLOSE_DELAY_MS = 150

/** Cara panel dibuka: klik/ketuk (menetap sampai ditutup) atau singgah kursor/fokus keyboard (ikut pergi). */
type Mode = 'click' | 'hover' | 'focus'

/**
 * Tombol "?" kecil + penjelasan istilah dalam bahasa awam (§10.5).
 * Desktop: terbuka saat kursor singgah atau tombol difokus keyboard, tertutup saat kursor/fokus pergi.
 * Klik/ketuk menetapkan panel; Enter/Spasi membuka (tombol asli), Esc/klik di luar menutup, fokus kembali ke tombol.
 */
export function InfoPopover({ label, title, children, align = 'start', className = '' }: Props) {
  const [mode, setMode] = useState<Mode | null>(null)
  const open = mode !== null
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // fokus yang dikembalikan ke tombol setelah Esc tidak boleh membuka panel lagi
  const returning = useRef(false)
  const id = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // geser horizontal (px) agar panel tidak keluar layar di HP; dihitung ulang tiap kali dibuka
  const [shift, setShift] = useState(0)

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])

  const close = useCallback((returnFocus: boolean) => {
    clearTimer()
    setMode(null)
    setShift(0)
    if (returnFocus) {
      returning.current = true
      btn.current?.focus()
      returning.current = false
    }
  }, [clearTimer])

  /** Buka/tutup setelah jeda; tidak mengganggu panel yang sudah ditetapkan dengan klik. */
  const later = useCallback((next: 'hover' | 'focus' | null, ms: number) => {
    clearTimer()
    timer.current = setTimeout(() => {
      timer.current = null
      setMode((m) => (m === 'click' ? m : next))
      if (next === null) setShift(0)
    }, ms)
  }, [clearTimer])

  useEffect(() => clearTimer, [clearTimer])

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
    // hanya buka dengan klik/ketuk yang memindahkan fokus ke panel; singgah kursor/fokus membiarkan fokus di tempatnya
    if (mode === 'click') panel.current?.focus()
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
  }, [open, mode, close])

  return (
    <span
      ref={wrap}
      className={`relative inline-flex ${className}`}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse' && mode !== 'click') later('hover', open ? 0 : OPEN_DELAY_MS)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && mode !== 'click') later(null, CLOSE_DELAY_MS)
      }}
      onBlur={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node | null)) {
          if (open) close(false)
          else clearTimer()
        }
      }}
    >
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onFocus={(e) => {
          // hanya fokus keyboard (Tab); fokus dari klik mouse ditangani onClick
          if (!returning.current && !open && e.currentTarget.matches(':focus-visible')) later('focus', OPEN_DELAY_MS)
        }}
        onClick={() => {
          clearTimer()
          // panel yang terbuka karena singgah ditetapkan oleh klik; klik kedua menutup
          if (mode === 'click') close(false)
          else setMode('click')
        }}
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
          <p className="mt-3 text-[12px] text-white/70">Tekan Esc untuk menutup</p>
        </div>
      ) : null}
    </span>
  )
}
