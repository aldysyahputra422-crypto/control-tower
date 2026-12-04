'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Lock, Search } from 'lucide-react'
import { StatusSwatch } from '@/components/ui/StatusSwatch'
import { formatActionTime } from '@/lib/advice/view'
import { formatTanggal } from '@/lib/domain/dates'
import { formatDateShort, formatRupiah } from '@/lib/format'
import {
  formatSeconds, inboundLate, inboundTimes, tempLine,
  type LotBatch, type LotDetail, type LotHold, type LotListItem, type LotSearchResult,
} from '@/lib/lots/view'
import { FEFO_META } from '@/lib/tower-view'
import { ExecutorChooser, primaryBtn, smallBtn } from './AdviceActions'
import { LOT_TRACK_EVENT, announceHold, takePendingTrack } from './lot-events'

const EXAMPLES = ['B-0078', 'GRS-261016-YGS', 'yoghurt stroberi']

/** '16 Okt 2026' (tanpa nama hari). */
const fullDate = (d: string) => formatTanggal(d).split(', ')[1]

function remaining(b: Pick<LotBatch, 'daysLeft' | 'damaged'>): string {
  if (b.damaged) return 'rusak'
  if (b.daysLeft > 0) return `${b.daysLeft} hari lagi`
  return b.daysLeft === 0 ? 'kedaluwarsa hari ini' : `lewat ${-b.daysLeft} hari`
}

/** Tulis ?lot= di URL (tautan bisa dibagikan) tanpa memuat ulang halaman. */
function syncUrl(lotCode: string | null) {
  try {
    const u = new URL(window.location.href)
    if (lotCode) u.searchParams.set('lot', lotCode)
    else u.searchParams.delete('lot')
    window.history.replaceState(window.history.state, '', u)
  } catch { /* abaikan */ }
}

/**
 * Kartu "Lacak & tahan lot": cari batch / lot / SKU, lihat sebaran lot di semua gudang, lalu tahan lot untuk sesi ini.
 * Tahan & lepas disimpan optimistis (dibatalkan bila server menolak) dan diumumkan ke rak FEFO lewat event.
 */
export function LotTrace({ initial, initialQuery, today }: { initial: LotSearchResult | null; initialQuery: string; today: string }) {
  const [query, setQuery] = useState(initialQuery)
  const [result, setResult] = useState<LotSearchResult | null>(initial)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const seq = useRef(0)

  const search = useCallback(async (q: string) => {
    const text = q.trim()
    if (!text) {
      setError('Ketik nomor batch, kode lot, atau nama SKU.')
      return
    }
    const my = ++seq.current
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/lots?q=${encodeURIComponent(text)}`)
      const data = await res.json().catch(() => null) as (LotSearchResult & { message?: string }) | null
      if (my !== seq.current) return
      if (!res.ok || !data) {
        setError(data?.message ?? 'Pencarian gagal. Coba lagi.')
        return
      }
      setResult(data)
      syncUrl(data.kind === 'lot' ? data.lot.lotCode : null)
    } catch {
      if (my === seq.current) setError('Koneksi terputus. Coba lagi.')
    } finally {
      if (my === seq.current) setLoading(false)
    }
  }, [])

  // "Lacak lot ini" dari rak FEFO: isi pencarian, cari, gulir ke kartu
  useEffect(() => {
    const go = (lotCode: string) => {
      setQuery(lotCode)
      void search(lotCode)
      card.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      input.current?.focus({ preventScroll: true })
    }
    const onTrack = () => {
      const lotCode = takePendingTrack()
      if (lotCode) go(lotCode)
    }
    onTrack() // diminta sebelum kartu ini terhidrasi
    window.addEventListener(LOT_TRACK_EVENT, onTrack)
    return () => window.removeEventListener(LOT_TRACK_EVENT, onTrack)
  }, [search])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void search(query)
  }
  const pick = (q: string) => {
    setQuery(q)
    void search(q)
  }

  const setHold = (lotCode: string, hold: LotHold | null) => setResult((cur) => (
    cur?.kind === 'lot' && cur.lot.lotCode === lotCode ? { ...cur, lot: { ...cur.lot, hold } } : cur
  ))

  return (
    <div ref={card} className="scroll-mt-4">
      <form role="search" aria-label="Lacak lot" onSubmit={submit} className="mt-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-[240px] sm:max-w-[420px]">
          <span className="sr-only">Nomor batch, kode lot, atau nama SKU</span>
          <Search aria-hidden size={16} strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            ref={input}
            type="search"
            name="lot"
            value={query}
            maxLength={60}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="B-0078, kode lot, atau nama SKU"
            className="h-10 w-full rounded-control bg-card pr-3 pl-9 text-[14px] text-ink ring-1 ring-hairline-strong ring-inset placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
          />
        </label>
        <button type="submit" disabled={loading} className={`${primaryBtn} h-10 px-4 text-[13px]`}>
          {loading ? 'Mencari…' : 'Cari'}
        </button>
        <p className="flex w-full flex-wrap items-center gap-1.5 text-[12px] leading-4 text-muted">
          <span>Contoh</span>
          {EXAMPLES.map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => pick(x)}
              className="inline-flex h-7 items-center rounded-control px-2 font-mono text-[12px] text-ink-2 ring-1 ring-hairline ring-inset transition-colors hover:bg-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
            >
              {x}
            </button>
          ))}
        </p>
      </form>
      {error ? <p role="alert" className="mt-2 text-[13px] text-kritis-ink">{error}</p> : null}

      <div aria-live="polite" aria-busy={loading} className={loading ? 'opacity-60 transition-opacity' : undefined}>
        {result?.kind === 'lot' ? (
          <LotResult lot={result.lot} ms={result.ms} today={today} onHold={setHold} />
        ) : result?.kind === 'list' ? (
          <LotList r={result} onOpen={pick} />
        ) : result?.kind === 'none' ? (
          <p data-testid="lot-none" className="mt-5 border-t border-hairline pt-4 text-[13px] text-ink-2">
            Tidak ada batch untuk “{result.query}”. Coba nomor batch, kode lot, atau sebagian nama produk.
            <span className="text-muted"> · {formatSeconds(result.ms)}</span>
          </p>
        ) : null}
      </div>
    </div>
  )
}

function LotList({ r, onOpen }: { r: Extract<LotSearchResult, { kind: 'list' }>; onOpen: (lotCode: string) => void }) {
  return (
    <div data-testid="lot-list" className="mt-5 border-t border-hairline pt-4">
      <p className="text-[13px] leading-5 text-ink-2 tabular-nums">
        <span className="font-medium text-ink">{r.total} lot</span> cocok dengan “{r.query}”
        {r.total > r.lots.length ? ` · ${r.lots.length} paling dekat kedaluwarsa` : ' · paling dekat kedaluwarsa dulu'}
        <span className="text-muted"> · {formatSeconds(r.ms)}</span>
      </p>
      <ul className="mt-2">
        {r.lots.map((l) => <LotListRow key={l.lotCode} l={l} onOpen={onOpen} />)}
      </ul>
    </div>
  )
}

function LotListRow({ l, onOpen }: { l: LotListItem; onOpen: (lotCode: string) => void }) {
  return (
    <li className="border-b border-hairline last:border-b-0">
      <button
        type="button"
        onClick={() => onOpen(l.lotCode)}
        className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 rounded-control px-2 py-2 text-left transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink md:grid-cols-[150px_minmax(0,1fr)_150px_150px]"
      >
        <span className="font-mono text-[13px] text-ink">{l.lotCode}</span>
        <span className="text-right text-[13px] text-ink tabular-nums md:order-3 md:text-left">
          {l.cartons} karton <span className="text-muted">· {l.warehouses} gudang</span>
        </span>
        <span className="min-w-0 text-[12px] leading-4 text-ink-2 md:order-2 md:text-[13px]">
          {l.skuName} <span className="text-muted">· {l.factoryName}{l.productionDate ? ` · produksi ${formatDateShort(l.productionDate)}` : ''}</span>
        </span>
        <span className="flex items-center justify-end gap-1.5 text-[12px] leading-4 text-ink-2 tabular-nums md:order-4 md:justify-start md:text-[13px]">
          <StatusSwatch s={l.status} />{FEFO_META[l.status].word} · exp {formatDateShort(l.expiry)}
          {l.held ? <span className="inline-flex items-center gap-1 font-medium text-ink"><Lock aria-hidden size={12} strokeWidth={2} />Ditahan</span> : null}
        </span>
      </button>
    </li>
  )
}

function LotResult({ lot, ms, today, onHold }: {
  lot: LotDetail; ms: number; today: string; onHold: (lotCode: string, hold: LotHold | null) => void
}) {
  const whs = new Set(lot.batches.map((b) => b.warehouseCode)).size
  return (
    <div data-testid="lot-result" data-lot={lot.lotCode} data-held={lot.hold ? '1' : undefined} className="mt-5 border-t border-hairline pt-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
        <div className="min-w-0">
          <p data-testid="lot-head" className="text-[14px] leading-6 text-ink-2">
            <span className="font-medium text-ink">Lot <span className="font-mono">{lot.lotCode}</span></span>
            {' · '}{lot.factory.name}
            {lot.productionDate ? ` · produksi ${fullDate(lot.productionDate)}` : ''}
            {' · '}<span className="text-ink">{lot.sku.name}</span>
            {' · '}kedaluwarsa {fullDate(lot.expiry)}
          </p>
          <p data-testid="lot-found" className="mt-0.5 text-[13px] leading-5 text-ink-2 tabular-nums">
            Ditemukan di <span className="font-medium text-ink">{whs} gudang</span> · {lot.totalCartons} karton · {formatRupiah(lot.totalValueRp)}
            <span className="whitespace-nowrap text-muted"> · {formatSeconds(ms)}</span>
          </p>
        </div>
        <HoldControl key={lot.lotCode} lot={lot} today={today} onHold={onHold} />
      </div>

      <div className="mt-4" role="table" aria-label={`Batch lot ${lot.lotCode} per gudang`}>
        <div role="rowgroup" className="hidden lg:block">
          <div role="row" className="grid grid-cols-[180px_90px_120px_150px_minmax(0,1.4fr)_minmax(0,1fr)] gap-x-4 border-b border-hairline pb-2 text-[12px] leading-4 text-muted">
            <span role="columnheader">Gudang · batch</span>
            <span role="columnheader" className="text-right">Karton</span>
            <span role="columnheader">Sisa umur</span>
            <span role="columnheader">Status rak</span>
            <span role="columnheader">Surat jalan masuk</span>
            <span role="columnheader">Suhu ruang sejak diterima</span>
          </div>
        </div>
        <div role="rowgroup">
          {lot.batches.map((b) => <BatchRow key={b.id} b={b} held={!!lot.hold} />)}
        </div>
      </div>

      <p data-testid="lot-others" className="mt-3 text-[12px] leading-4 text-muted tabular-nums">
        {lot.hold ? 'Hanya lot ini yang ditahan.' : 'Bila ditahan, hanya lot ini yang berhenti.'}{' '}
        {lot.others.lots
          ? <>{lot.others.lots} lot lain {lot.sku.name} ({lot.others.cartons} karton) tetap <span className="text-ink-2">Boleh keluar</span>.</>
          : <>Tidak ada lot lain {lot.sku.name} di stok.</>}
      </p>
    </div>
  )
}

function BatchRow({ b, held }: { b: LotBatch; held: boolean }) {
  const late = b.inbound ? inboundLate(b.inbound) : null
  const cell = 'min-w-0'
  return (
    <div
      role="row"
      data-testid="lot-batch"
      data-batch={b.id}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-b border-hairline py-3 text-[13px] leading-5 last:border-b-0 lg:grid-cols-[180px_90px_120px_150px_minmax(0,1.4fr)_minmax(0,1fr)] lg:items-baseline lg:py-2.5"
    >
      <span role="cell" className={`${cell} text-ink`}>
        {b.warehouseName} <span className="font-mono text-[12px] text-muted">· {b.id}</span>
      </span>
      <span role="cell" className="text-right text-ink tabular-nums">{b.qtyCartons} <span className="text-muted lg:hidden">karton</span></span>
      <span role="cell" className={`${cell} text-ink-2 tabular-nums`}>{remaining(b)}</span>
      <span role="cell" className="flex items-center justify-end gap-1.5 text-ink lg:justify-start">
        <StatusSwatch s={b.status} />{FEFO_META[b.status].word}
        {held ? <span className="inline-flex items-center gap-1 font-medium"><span aria-hidden className="text-muted">·</span><Lock aria-hidden size={12} strokeWidth={2} />Ditahan</span> : null}
      </span>
      <span role="cell" className={`${cell} col-span-2 text-[12px] leading-4 text-ink-2 lg:col-span-1 lg:text-[13px] lg:leading-5`}>
        <span className="text-muted lg:hidden">Masuk: </span>
        {b.inbound ? (
          <>
            <span className="font-mono text-[12px]">{b.inbound.sjCode}</span> · {b.inbound.route}
            <span className="block text-muted tabular-nums">
              {inboundTimes(b.inbound)}
              {late ? <> · <span className={late.late ? 'font-medium text-ink' : undefined}>{late.text}</span></> : null}
            </span>
          </>
        ) : (
          <>Diterima {formatDateShort(b.receivedDate)} <span className="text-muted">· kedatangan sebelum 30 hari terakhir</span></>
        )}
      </span>
      <span role="cell" className={`${cell} col-span-2 text-[12px] leading-4 lg:col-span-1 lg:text-[13px] lg:leading-5 ${b.temp.status === 'menyimpang' ? 'font-medium text-ink' : 'text-ink-2'}`}>
        <span className="font-normal text-muted lg:hidden">Suhu ruang: </span>
        {tempLine(b.temp)}
        {b.temp.partial ? <span className="font-normal text-muted"> · data suhu 30 hari</span> : null}
      </span>
    </div>
  )
}

function HoldControl({ lot, today, onHold }: { lot: LotDetail; today: string; onHold: (lotCode: string, hold: LotHold | null) => void }) {
  const [choosing, setChoosing] = useState(false)
  const [pick, setPick] = useState(lot.executors[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const focusNext = useRef(false)
  const holdBtn = useRef<HTMLButtonElement>(null)
  const releaseBtn = useRef<HTMLButtonElement>(null)
  const firstRadio = useRef<HTMLInputElement>(null)
  const hold = lot.hold

  useEffect(() => {
    if (!focusNext.current) return
    focusNext.current = false
    if (choosing) firstRadio.current?.focus()
    else (hold ? releaseBtn.current : holdBtn.current)?.focus()
  }, [choosing, hold])

  const send = async (method: 'POST' | 'DELETE', optimistic: LotHold | null, prev: LotHold | null) => {
    setBusy(true)
    setError(null)
    focusNext.current = true
    onHold(lot.lotCode, optimistic)
    announceHold(lot.lotCode, optimistic !== null)
    const rollback = (msg: string) => {
      onHold(lot.lotCode, prev)
      announceHold(lot.lotCode, prev !== null)
      setError(msg)
    }
    try {
      const res = await fetch('/api/lot-holds', {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lotCode: lot.lotCode, actor: optimistic?.actor }),
      })
      const data = await res.json().catch(() => null) as { hold?: LotHold; message?: string } | null
      if (!res.ok) return rollback(data?.message ?? 'Gagal menyimpan. Coba lagi.')
      if (method === 'POST' && data?.hold) onHold(lot.lotCode, data.hold)
    } catch {
      rollback('Koneksi terputus. Coba lagi.')
    } finally {
      setBusy(false)
    }
  }

  const confirm = () => {
    const e = lot.executors.find((x) => x.id === pick)
    if (!e || busy) return
    setChoosing(false)
    void send('POST', { lotCode: lot.lotCode, actor: e.id, actorLabel: e.label, at: new Date().toISOString() }, null)
  }

  return (
    <div data-testid="lot-hold" data-state={hold ? 'ditahan' : 'bebas'} className="shrink-0 lg:max-w-[480px] lg:text-right">
      {choosing ? (
        <div className="lg:text-left">
          <ExecutorChooser
            legend="Siapa yang menahan lot ini?" executors={lot.executors} pick={pick} onPick={setPick}
            onConfirm={confirm} onCancel={() => { focusNext.current = true; setChoosing(false) }} disabled={busy} firstRef={firstRadio}
          />
        </div>
      ) : hold ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:justify-end">
          <p data-testid="lot-hold-line" className="flex items-start gap-1.5 text-[13px] leading-5">
            <Lock aria-hidden size={14} strokeWidth={2} className="mt-[3px] shrink-0 text-ink" />
            <span>
              <span className="font-medium text-ink">Ditahan</span>
              <span className="text-ink-2"> · {hold.actorLabel} · <span className="whitespace-nowrap tabular-nums">{formatActionTime(hold.at, today)}</span></span>
            </span>
          </p>
          <button ref={releaseBtn} type="button" aria-disabled={busy} onClick={() => { if (!busy) void send('DELETE', null, hold) }} className={smallBtn}>
            Lepas tahanan
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:justify-end">
          <p className="text-[12px] leading-4 text-muted">Semua batch lot ini berhenti dikirim</p>
          <button
            ref={holdBtn} type="button" aria-disabled={busy}
            onClick={() => { if (busy) return; focusNext.current = true; setChoosing(true) }}
            className={`${smallBtn} gap-1.5`}
          >
            <Lock aria-hidden size={13} strokeWidth={2} />Tahan lot ini
          </button>
        </div>
      )}
      {error ? <p role="alert" className="mt-1 text-[12px] leading-4 text-kritis-ink">{error}</p> : null}
    </div>
  )
}
