'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowRight, ChevronRight, Lock } from 'lucide-react'
import { BandList, type BandSel } from './BandList'
import { ListRow } from './BatchListRow'
import { Stamp } from '@/components/ui/Stamp'
import type { FefoStatus } from '@/lib/domain/fefo'
import { bandList, weekList } from '@/lib/fefo-rack'
import { addDays } from '@/lib/domain/dates'
import { formatDateShort, formatRupiah } from '@/lib/format'
import { TERMS, ZONE_LABEL, batchTag, type ZoneName } from '@/lib/tower-view'
import { BatchDetail, type DetailBatch } from './BatchDetail'
import { LOT_HOLD_EVENT, markRack, trackLot, type LotHoldDetail } from './lot-events'

/** Ringkasan "Tangani minggu ini" dari server: hanya ≤ 10 baris yang langsung tampil. */
export type WeekSummary = {
  blocked: { count: number; valueRp: number; expired: number; damaged: number }
  urgentCount: number; urgentValueRp: number; shown: DetailBatch[]
  kritisCount: number; kritisValueRp: number; rest: number
}

/** Katalog SKU kecil (± 10 entri) untuk melengkapi data-* balok. */
export type SkuCatalog = Record<string, { name: string; zone: ZoneName; cost: number }>
type Ctx = { names: Record<string, string>; skus: SkuCatalog; today: string }

/**
 * Detail batch dari data-* balok rak + katalog SKU (server menulisnya; tidak ada array batch di props klien).
 * Turunan sama dengan lapisan kueri: nilai = karton × harga pokok, kedaluwarsa = hari ini + sisa hari.
 */
function readBatch(el: HTMLElement, { names, skus, today }: Ctx): DetailBatch {
  const d = el.dataset
  const code = d.wh!
  const sku = skus[d.sku!]
  const qty = Number(d.qty)
  const days = Number(d.days)
  return {
    id: d.batch!, skuCode: d.sku!, skuName: sku?.name ?? d.sku!, zone: sku?.zone ?? 'chilled', qtyCartons: qty,
    unitCostRp: sku?.cost ?? 0, expiry: addDays(today, days), daysLeft: days, damaged: d.dmg === '1',
    status: d.band as FefoStatus, valueRp: qty * (sku?.cost ?? 0), warehouseName: names[code] ?? code, warehouseCode: code,
    lotCode: d.lot ?? '', held: d.held === '1',
  }
}

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'])
const CALLOUT_W = 312

const TAG_INK: Record<FefoStatus, string> = {
  hitam: 'text-ink', merah: 'text-kritis-ink', kuning: 'text-waspada-ink', hijau: 'text-aman-ink',
}

/** Jadikan `el` satu-satunya tab stop di rak barisnya (roving tabindex). */
function makeTabStop(list: Element, el: HTMLElement) {
  for (const o of list.querySelectorAll<HTMLElement>('[data-batch]')) o.tabIndex = o === el ? 0 : -1
}

/** Kiri/kanan = balok sebelum/sesudah (urut sisa umur), atas/bawah = balok di tumpukan yang sama, Home/End = ujung rak. */
function onArrow(e: KeyboardEvent<HTMLDivElement>) {
  if (!KEYS.has(e.key)) return
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-batch]')
  const list = el?.closest('ul')
  if (!el || !list) return
  const items = [...list.querySelectorAll<HTMLElement>('[data-batch]')]
  const i = items.indexOf(el)
  let j = i
  if (e.key === 'ArrowRight') j = Math.min(items.length - 1, i + 1)
  else if (e.key === 'ArrowLeft') j = Math.max(0, i - 1)
  else if (e.key === 'Home') j = 0
  else if (e.key === 'End') j = items.length - 1
  else {
    const want = Number(el.dataset.stack) + (e.key === 'ArrowUp' ? 1 : -1)
    const k = items.findIndex((o) => o.dataset.band === el.dataset.band && o.dataset.bin === el.dataset.bin && Number(o.dataset.stack) === want)
    if (k >= 0) j = k
  }
  e.preventDefault()
  makeTabStop(list, items[j])
  items[j].focus()
}

/**
 * Klien tipis di atas rak yang dirender server: delegasi klik/keyboard pada `[data-batch]`, callout ber-stempel
 * di samping balok, daftar "Tangani minggu ini" (fallback keyboard untuk balok kecil), dan dialog detail batch.
 */
export function FefoInteractive({ names, skus, today, week, heldLots, style, children }: {
  names: Record<string, string>; skus: SkuCatalog; today: string; week: WeekSummary
  /** Lot yang ditahan sesi ini (dari server) dengan jumlah balok yang terlihat di rak. */
  heldLots: { lotCode: string; batches: number }[]
  style?: CSSProperties; children: ReactNode
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const callout = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const [open, setOpen] = useState<{ id: string; left: number; top: number; b: DetailBatch } | null>(null)
  const [detail, setDetail] = useState<DetailBatch | null>(null)
  const detailOpen = useRef(false)
  // "Lihat semua": seluruh batch Kritis, dibaca dari rak saat diminta
  const [kritis, setKritis] = useState<DetailBatch[] | null>(null)
  const all = kritis !== null
  const [band, setBand] = useState<{ sel: BandSel; rows: DetailBatch[] } | null>(null)
  const bandOpener = useRef<HTMLElement | null>(null)

  const block = useCallback((id: string) => wrap.current?.querySelector<HTMLElement>(`[data-batch="${CSS.escape(id)}"]`) ?? null, [])
  const ctx = useMemo<Ctx>(() => ({ names, skus, today }), [names, skus, today])
  const readAll = useCallback(
    () => [...(wrap.current?.querySelectorAll<HTMLElement>('[data-batch]') ?? [])].map((el) => readBatch(el, ctx)),
    [ctx],
  )

  const [held, setHeld] = useState(heldLots)
  const tracking = useRef(false)

  // kartu lot menahan / melepas lot: tandai balok langsung di DOM rak, perbarui callout & catatan di bawah rak
  useEffect(() => {
    const onHold = (e: Event) => {
      const { lotCode, held: on } = (e as CustomEvent<LotHoldDetail>).detail
      const w = wrap.current
      if (!w) return
      markRack(w, lotCode, on)
      const n = w.querySelectorAll(`[data-batch][data-lot="${CSS.escape(lotCode)}"]`).length
      setHeld((cur) => [...cur.filter((x) => x.lotCode !== lotCode), ...(on ? [{ lotCode, batches: n }] : [])])
      setOpen((cur) => (cur && cur.b.lotCode === lotCode ? { ...cur, b: { ...cur.b, held: on } } : cur))
      setDetail((cur) => (cur && cur.lotCode === lotCode ? { ...cur, held: on } : cur))
    }
    window.addEventListener(LOT_HOLD_EVENT, onHold)
    return () => window.removeEventListener(LOT_HOLD_EVENT, onHold)
  }, [])

  /** "Lacak lot ini": tutup callout/dialog tanpa mengembalikan fokus ke rak, lalu kartu lot mengambil alih. */
  const track = useCallback((lotCode: string) => {
    tracking.current = true
    detailOpen.current = false
    setDetail(null)
    setOpen((cur) => {
      if (cur) block(cur.id)?.setAttribute('aria-expanded', 'false')
      return null
    })
    requestAnimationFrame(() => {
      trackLot(lotCode)
      setTimeout(() => { tracking.current = false }, 300)
    })
  }, [block])

  const place = useCallback((id: string) => {
    const el = block(id)
    const w = wrap.current
    if (!el || !w) return null
    const r = el.getBoundingClientRect()
    const o = w.getBoundingClientRect()
    let left = r.right - o.left + 8
    if (left + CALLOUT_W > o.width) left = Math.max(0, r.left - o.left - 8 - CALLOUT_W)
    const top = Math.max(0, r.top - o.top - 24)
    return { id, left, top }
  }, [block])

  const close = useCallback((returnFocus: boolean) => {
    setOpen((cur) => {
      if (cur) block(cur.id)?.setAttribute('aria-expanded', 'false')
      return null
    })
    if (returnFocus) opener.current?.focus()
  }, [block])

  const show = useCallback((id: string, from: HTMLElement) => {
    const el = block(id)
    if (!el) return
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const list = el.closest('ul')
    if (list) makeTabStop(list, el)
    for (const o of wrap.current!.querySelectorAll('[data-batch][aria-expanded="true"]')) o.setAttribute('aria-expanded', 'false')
    el.setAttribute('aria-expanded', 'true')
    opener.current = from
    const pos = place(id)
    setOpen(pos ? { ...pos, b: readBatch(el, ctx) } : null)
  }, [block, place, ctx])

  // fokus pindah ke callout saat dibuka; Esc / klik di luar menutup
  useLayoutEffect(() => {
    if (open) callout.current?.focus()
  }, [open?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !detail) {
        e.preventDefault()
        close(true)
      }
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (callout.current?.contains(t) || t.closest('[data-batch],[data-open-batch]')) return
      close(false)
    }
    const onResize = () => setOpen((cur) => { const p = cur && place(cur.id); return cur && p ? { ...cur, ...p } : cur })
    // rak bisa digulir mendatar (layar sempit): callout ikut pindah bersama baloknya,
    // dan ditutup bila balok sudah keluar dari area rak yang terlihat
    const onScroll = (e: Event) => {
      const scroller = e.target as HTMLElement
      if (!(scroller instanceof HTMLElement) || !scroller.contains(block(open.id))) return
      const el = block(open.id)!
      const r = el.getBoundingClientRect()
      const v = scroller.getBoundingClientRect()
      if (r.right < v.left || r.left > v.right) close(false)
      else setOpen((cur) => { const p = cur && place(cur.id); return cur && p ? { ...cur, ...p } : cur })
    }
    const w = wrap.current
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('resize', onResize)
    w?.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('resize', onResize)
      w?.removeEventListener('scroll', onScroll, true)
    }
  }, [open, detail, close, place, block])

  const b = open?.b
  const rows = kritis ?? week.shown

  return (
    <div
      ref={wrap}
      style={style}
      className="relative min-w-0"
      onKeyDown={onArrow}
      onFocus={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-batch]')
        const list = el?.closest('ul')
        if (el && list) makeTabStop(list, el)
      }}
      onClick={(e) => {
        const sum = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-band-list]')
        if (sum && !sum.disabled) {
          const [code, status] = sum.dataset.bandList!.split('|') as [string, FefoStatus]
          close(false)
          bandOpener.current = sum
          const sel = { code: code === 'ALL' ? null : code, status }
          setBand({ sel, rows: bandList(readAll(), sel.code, sel.status) })
          return
        }
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-batch]')
        if (!el) return
        if (open?.id === el.dataset.batch) close(false)
        else show(el.dataset.batch!, el)
      }}
    >
      {children}

      {held.length ? (
        <p data-testid="rack-held-note" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-4 text-ink-2">
          <span aria-hidden className="rk-held-sample" />
          <span>
            <span className="font-medium text-ink">Ditahan</span> di sesi ini:{' '}
            {held.map((h, i) => (
              <span key={h.lotCode}>
                {i ? ', ' : ''}lot <span className="font-mono">{h.lotCode}</span> <span className="tabular-nums">({h.batches} batch)</span>
              </span>
            ))}
            . Jangan kirim sampai tahanan dilepas.
          </span>
        </p>
      ) : null}

      {/* Tangani minggu ini: selalu terlihat, fallback keyboard untuk balok kecil */}
      <section data-tour="minggu" aria-labelledby="minggu-title" className="mt-6 grid gap-x-6 gap-y-4 border-t border-hairline pt-5 lg:grid-cols-[216px_minmax(0,1fr)]">
        <div>
          <div className="flex items-center gap-2">
            <h3 id="minggu-title" className="text-[16px] leading-6 font-medium text-ink">Tangani minggu ini</h3>
          </div>
          <p className="mt-1 text-[13px] leading-5 text-ink-2">{TERMS.minggu.hint}</p>
        </div>
        <div className="min-w-0">
          <div className="mb-4 border-b border-hairline pb-2">
          <button
            type="button"
            data-testid="minggu-blocked"
            data-band-list="ALL|hitam"
            aria-haspopup="dialog"
            disabled={week.blocked.count === 0}
            className="grid min-h-11 w-full grid-cols-[64px_minmax(0,1fr)_auto_16px] items-center gap-3 rounded-card px-2 py-2 text-left transition-colors enabled:hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
          >
            <span aria-hidden className="grid h-12 w-16 place-items-center rounded-[6px] bg-expired font-mono text-[12px] font-medium tracking-[0.04em] text-white">EXP</span>
            <span className="min-w-0">
              <span className="block text-[14px] font-medium text-ink tabular-nums">{week.blocked.count} batch diblokir</span>
              <span className="block text-[12px] leading-4 text-muted tabular-nums">
                Expired atau rusak · {week.blocked.expired} kedaluwarsa, {week.blocked.damaged} rusak · di karantina
              </span>
            </span>
            <span className="text-right">
              <span className="block text-[14px] font-medium whitespace-nowrap text-ink tabular-nums">{formatRupiah(week.blocked.valueRp)}</span>
              <span className="block text-[12px] leading-4 text-muted">tidak bisa dijual</span>
            </span>
            <ChevronRight aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
          </button>
          </div>
          <p className="flex justify-between gap-3 px-2 text-[12px] leading-4 text-muted tabular-nums">
            <span>{all ? `Semua batch Kritis · ${week.kritisCount} batch, urut sisa hari` : `Kritis, 7 hari atau kurang · ${week.urgentCount} batch, urut sisa hari`}</span>
            <span>nilai stok {formatRupiah(all ? week.kritisValueRp : week.urgentValueRp)}</span>
          </p>
          {rows.length ? (
            <ul
              aria-label="Batch yang harus ditangani"
              className="mt-1.5 grid gap-x-6 gap-y-0.5 xl:grid-flow-col xl:grid-cols-2 xl:[grid-template-rows:repeat(var(--rows),auto)]"
              style={{ '--rows': Math.ceil(rows.length / 2) } as React.CSSProperties}
            >
              {rows.map((x) => <ListRow key={x.id} b={x} onOpen={show} />)}
            </ul>
          ) : (
            <p className="mt-2 px-2 text-[13px] text-muted">Tidak ada batch Kritis yang kedaluwarsa dalam 7 hari.</p>
          )}
          {week.rest > 0 || all ? (
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-hairline px-2 pt-3 text-[13px] text-ink-2">
              <span className="tabular-nums">{all ? 'Menampilkan semua batch Kritis' : `${week.rest} batch Kritis lain, sampai 30 hari`}</span>
              <button
                type="button"
                aria-expanded={all}
                onClick={() => setKritis(all ? null : weekList(readAll()).kritis)}
                className="inline-flex h-8 items-center rounded-control px-2.5 font-medium text-ink transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                {all ? 'Tampilkan 7 hari saja' : `Lihat semua ${week.kritisCount}`}
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {open && b ? (
        <div
          ref={callout}
          role="dialog"
          aria-labelledby="callout-sku"
          tabIndex={-1}
          data-testid="batch-callout"
          onKeyDown={(e) => {
            // Shift+Tab keluar dari callout (dari callout itu sendiri atau tombol pertamanya) → kembali ke pembukanya
            if (e.key !== 'Tab' || !e.shiftKey) return
            const first = callout.current?.querySelector<HTMLElement>('button, a[href]')
            if (e.target === callout.current || e.target === first) {
              e.preventDefault()
              close(true)
            }
          }}
          onBlur={(e) => {
            const next = e.relatedTarget as HTMLElement | null
            if (next && !callout.current?.contains(next) && !detailOpen.current) close(false)
          }}
          className="absolute z-30 rounded-card bg-card p-3.5 shadow-[0_0_0_1px_var(--color-hairline-strong),0_8px_24px_rgb(0_0_0/0.08)] outline-none"
          style={{ left: open.left, top: open.top, width: CALLOUT_W }}
        >
          <p className="flex justify-between gap-2 text-[12px] leading-4 text-muted">
            <span className="font-mono">{b.id}</span>
            <span className={`font-medium ${TAG_INK[b.status]}`}>{batchTag(b)}</span>
          </p>
          <div className="mt-2 grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3">
            <Stamp b={b} />
            <div className="min-w-0">
              <p id="callout-sku" className="text-[14px] leading-5 font-medium text-ink">{b.skuName}</p>
              <p className="text-[13px] leading-5 text-ink-2 tabular-nums">
                {ZONE_LABEL[b.zone]} · {b.qtyCartons} karton · exp {formatDateShort(b.expiry)}
              </p>
              <p className="text-[12px] leading-4 text-muted">Gudang {b.warehouseName}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-hairline pt-2.5">
            <span className="text-[14px] font-medium text-ink tabular-nums">
              <span className="text-[12px] font-normal text-muted">nilai stok </span>{formatRupiah(b.valueRp)}
            </span>
            <button
              type="button"
              onClick={() => {
                detailOpen.current = true
                setDetail(b)
              }}
              className="-mr-1.5 inline-flex h-8 items-center gap-1 rounded-control px-1.5 text-[13px] text-ink transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Lihat detail <ArrowRight aria-hidden size={16} strokeWidth={1.5} />
            </button>
          </div>
          {b.lotCode ? (
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-hairline pt-1.5 text-[12px] leading-4">
              <span data-testid="callout-lot" className="min-w-0 text-muted">
                Lot <span className="font-mono text-ink-2">{b.lotCode}</span>
                {b.held ? (
                  <span className="ml-1.5 inline-flex items-center gap-1 font-medium text-ink">
                    <Lock aria-hidden size={12} strokeWidth={2} />Ditahan
                  </span>
                ) : null}
              </span>
              <a
                href="#lot"
                onClick={(e) => { e.preventDefault(); track(b.lotCode) }}
                className="-mr-1.5 shrink-0 rounded-control px-1.5 py-1 font-medium text-ink underline decoration-hairline-strong underline-offset-2 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
              >
                Lacak lot ini
              </a>
            </div>
          ) : null}
        </div>
      ) : null}

      <BandList
        sel={band?.sel ?? null}
        rows={band?.rows ?? []}
        warehouseName={band?.sel.code ? names[band.sel.code] ?? band.sel.code : null}
        onPick={(id) => {
          // tutup daftar tanpa mengembalikan fokus; callout mengambil fokus, Esc kembali ke tombol ringkasan
          const from = bandOpener.current
          setBand(null)
          if (from) requestAnimationFrame(() => show(id, from))
        }}
        onClose={() => {
          setBand(null)
          bandOpener.current?.focus()
        }}
      />
      <BatchDetail
        batch={detail}
        onTrack={track}
        onClose={() => {
          detailOpen.current = false
          setDetail(null)
          if (tracking.current) return
          if (callout.current) callout.current.focus()
          else opener.current?.focus()
        }}
      />
    </div>
  )
}
