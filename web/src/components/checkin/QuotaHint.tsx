'use client'

import { useEffect, useState } from 'react'

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok'; used: number; capacity: number }
  | { kind: 'error' }

type Fetched = { key: string; data: { used: number; capacity: number } | null }

/** Sisa kuota truk untuk gudang + tanggal terpilih. Diperbarui saat salah satunya berubah. */
export function QuotaHint({ warehouse, date, refreshKey = 0 }: { warehouse: string; date: string; refreshKey?: number }) {
  const key = warehouse && date ? `${warehouse}|${date}|${refreshKey}` : ''
  const [fetched, setFetched] = useState<Fetched | null>(null)

  useEffect(() => {
    if (!key) return
    const ctrl = new AbortController()
    fetch(`/api/quota?warehouse=${encodeURIComponent(warehouse)}&date=${encodeURIComponent(date)}`, { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { used: number; capacity: number }) => setFetched({ key, data: { used: j.used, capacity: j.capacity } }))
      .catch((e: unknown) => { if (!(e instanceof DOMException && e.name === 'AbortError')) setFetched({ key, data: null }) })
    return () => ctrl.abort()
  }, [key, warehouse, date])

  const state: State = !key ? { kind: 'idle' }
    : fetched?.key !== key ? { kind: 'loading' }
    : fetched.data ? { kind: 'ok', ...fetched.data }
    : { kind: 'error' }

  let dot = 'bg-neutral-300'
  let text = 'Pilih gudang dan tanggal untuk melihat kuota.'
  if (state.kind === 'loading') text = 'Mengecek kuota…'
  if (state.kind === 'error') text = 'Kuota belum bisa dicek. Tetap bisa didaftarkan.'
  if (state.kind === 'ok') {
    const left = Math.max(0, state.capacity - state.used)
    if (left === 0) { dot = 'bg-merah'; text = `Penuh (${state.used}/${state.capacity}) — pilih tanggal lain` }
    else { dot = left === 1 ? 'bg-kuning' : 'bg-hijau'; text = `Sisa ${left} slot` }
  }
  const full = state.kind === 'ok' && state.used >= state.capacity

  return (
    <p aria-live="polite" className={`flex items-center gap-2 text-[14px] ${full ? 'font-medium text-merah' : 'text-neutral-600'}`}>
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${dot} ${state.kind === 'loading' ? 'animate-pulse' : ''}`} />
      <span>{text}</span>
    </p>
  )
}
