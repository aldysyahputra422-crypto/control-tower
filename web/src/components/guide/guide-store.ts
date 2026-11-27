'use client'

import { useSyncExternalStore } from 'react'
import { GUIDE_HIDE_STYLE_ID, readGuideOpen, writeGuideOpen } from '@/lib/guide'

const listeners = new Set<() => void>()
let cache: boolean | null = null

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function get(): boolean {
  if (cache === null) cache = readGuideOpen(storage())
  return cache
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Nilai klien yang sebenarnya (bukan snapshot server saat hidrasi). */
export function isGuideOpenNow(): boolean {
  return get()
}

/** Lepas gaya penyembunyi sebelum-hidrasi — HANYA bila panel memang terbuka di klien (kalau tidak: kedip). */
export function releaseGuideHide() {
  if (get()) document.getElementById(GUIDE_HIDE_STYLE_ID)?.remove()
}

export function setGuideOpen(open: boolean) {
  cache = open
  writeGuideOpen(storage(), open)
  if (open) document.getElementById(GUIDE_HIDE_STYLE_ID)?.remove()
  for (const fn of listeners) fn()
}

/**
 * Server (dan hidrasi) selalu merender panel terbuka supaya kunjungan pertama tidak bergeser setelah hidrasi.
 * Pengunjung yang pernah menutupnya tidak melihat kilasan: skrip `GUIDE_BOOT` (layout, sebelum hidrasi)
 * menyembunyikan panel lewat CSS, lalu ReadingGuide melepas gaya itu setelah status klien terbaca.
 */
export function useGuideOpen(): boolean {
  return useSyncExternalStore(subscribe, get, () => true)
}

let focusPending = false
/** Minta panel memindahkan fokus (dan menggulir) ke judulnya saat berikutnya dirender terbuka. */
export function openGuideAndFocus() {
  if (get()) {
    // sudah terbuka: langsung ke judulnya
    const t = document.getElementById('guide-title')
    t?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    t?.focus({ preventScroll: true })
    return
  }
  focusPending = true
  setGuideOpen(true)
}
export function takeGuideFocus(): boolean {
  const v = focusPending
  focusPending = false
  return v
}
