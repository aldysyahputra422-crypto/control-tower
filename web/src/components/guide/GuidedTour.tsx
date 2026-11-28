'use client'

import { useEffect } from 'react'
import { TOUR_STEPS } from '@/lib/tour-steps'
import { markTourSeen, tourSeen } from './guide-store'

let running = false

/** Muat driver.js lebih awal (hover/fokus tombol) supaya klik terasa langsung. */
export function preloadTour() {
  void import('driver.js').catch(() => {})
}

function shown(el: Element | null): el is HTMLElement {
  return el instanceof HTMLElement && (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0)
}

/**
 * Tur gelap: satu bagian disorot per langkah. driver.js diimpor di sini saja (tidak masuk bundle awal).
 * Langkah yang elemennya tidak ada (mis. panel kosong / gagal) dilewati. Menutup di langkah mana pun
 * (Lewati, Esc, Selesai) menandai tur sudah dilihat.
 */
export async function startTour(): Promise<void> {
  if (running) return
  const steps = TOUR_STEPS.flatMap((s) => {
    const el = document.querySelector(s.target)
    return shown(el) ? [{ ...s, el }] : []
  })
  if (!steps.length) return
  running = true
  // fokus dikembalikan ke pembuka (tombol "Cara membaca") setelah tur ditutup
  const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
  let mod: typeof import('driver.js')
  try {
    mod = await import('driver.js')
  } catch {
    running = false
    return
  }
  // Tab / Shift+Tab terjebak di dalam popover selama tur terbuka
  let popoverEl: HTMLElement | null = null
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !popoverEl) return
    const items = Array.from(popoverEl.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((b) => !(b as HTMLButtonElement).disabled && b.offsetParent !== null && getComputedStyle(b).visibility !== 'hidden')
    if (!items.length) { e.preventDefault(); return }
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (!popoverEl.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus({ preventScroll: true }) }
    else if (e.shiftKey && active === first) { e.preventDefault(); last.focus({ preventScroll: true }) }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus({ preventScroll: true }) }
  }
  document.addEventListener('keydown', trap, true)
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const tour = mod.driver({
    animate: !reduce,
    smoothScroll: false,
    overlayColor: '#0b0c0e',
    overlayOpacity: 0.75,
    stagePadding: 6,
    stageRadius: 14,
    popoverOffset: 12,
    popoverClass: 'ct-tour',
    allowClose: true,
    // klik di area gelap tidak menutup: tur dibaca satu per satu; keluar lewat "Lewati" atau Esc
    overlayClickBehavior: () => {},
    disableActiveInteraction: true,
    showProgress: true,
    progressText: '{{current}} dari {{total}}',
    showButtons: ['next', 'previous', 'close'],
    nextBtnText: 'Lanjut',
    prevBtnText: 'Kembali',
    doneBtnText: 'Selesai',
    steps: steps.map((s) => ({
      element: s.el,
      popover: { title: s.title, description: s.body, side: 'bottom', align: 'start' },
    })),
    onPopoverRender: (p, { driver }) => {
      const w = p.wrapper
      popoverEl = w
      w.setAttribute('role', 'dialog')
      w.setAttribute('aria-modal', 'true')
      w.setAttribute('aria-labelledby', p.title.id)
      w.setAttribute('aria-describedby', p.description.id)
      // tombol tutup bawaan (×) jadi "Lewati" di kaki popover, sebelum Kembali/Lanjut
      p.closeButton.textContent = 'Lewati'
      p.closeButton.removeAttribute('aria-label')
      p.closeButton.classList.add('ct-tour-skip')
      p.footerButtons.prepend(p.closeButton)
      if (!driver.hasPreviousStep()) p.previousButton.style.display = 'none'
      // driver.js memfokuskan tombol pertama (Lewati); arahkan ke Lanjut setelahnya
      queueMicrotask(() => p.nextButton.focus({ preventScroll: true }))
    },
    onHighlighted: (el, _step, { driver }) => {
      // rak di HP digulir mendatar ke tengah oleh scrollIntoView; kembalikan ke kiri (yang paling mendesak)
      const sc = el instanceof HTMLElement ? el.closest<HTMLElement>('.overflow-x-auto') : null
      if (sc && sc.scrollLeft > 0) {
        sc.scrollLeft = 0
        driver.refresh()
      }
    },
    // onDestroyed driver.js tidak selalu terpanggil (hanya bila ada elemen aktif); onDestroyStarted selalu
    // terpanggil untuk Esc, Lewati, dan Selesai: tandai dilihat di sini lalu tutup sendiri
    onDestroyStarted: (_el, _step, { driver }) => {
      markTourSeen()
      running = false
      document.removeEventListener('keydown', trap, true)
      popoverEl = null
      driver.destroy()
      // driver.js memfokus ulang elemen lamanya setelah hook ini: tunggu satu frame
      requestAnimationFrame(() => {
        if (opener?.isConnected) opener.focus({ preventScroll: true })
      })
    },
  })
  tour.drive()
}

/** Tanpa UI: pada kunjungan pertama memutar tur sekali, setelah halaman tenang (≈ 2 dtk). */
export function GuidedTour() {
  useEffect(() => {
    if (tourSeen()) return
    let cancelled = false
    let idle: number | undefined
    const run = async () => {
      // dasbor datang lewat streaming: tunggu sasaran pertama muncul (maks ± 15 dtk)
      for (let i = 0; i < 30 && !cancelled && !document.querySelector(TOUR_STEPS[0].target); i++) {
        await new Promise((r) => setTimeout(r, 500))
      }
      if (!cancelled && !tourSeen()) await startTour()
    }
    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(() => void run(), { timeout: 1000 })
      else void run()
    }, 2000)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      if (idle !== undefined) window.cancelIdleCallback(idle)
    }
  }, [])
  return null
}
