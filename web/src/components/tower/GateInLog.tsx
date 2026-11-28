'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition, type KeyboardEvent } from 'react'
import { Check, Clock, MapPin, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { PanelHead } from '@/components/ui/CardTitle'
import { TermInfo } from '@/components/ui/TermInfo'
import { formatTanggal } from '@/lib/domain/dates'
import type { TowerFilters } from '@/lib/queries/filters'
import { BOOKING_STATUS, GATE_PAGE, TERMS, WA_STATUS, nextActions, type BookingStatus, type GateRow, type GateTab } from '@/lib/tower-view'
import { PhotoModal, type PhotoTarget } from './PhotoModal'
import { TruckIllustration } from './TruckIllustration'

type Row = GateRow
type TabKey = GateTab

const PAGE = GATE_PAGE
const NO_EXTRA: Record<TabKey, Row[]> = { today: [], upcoming: [], past: [] }
const TABS: { key: TabKey; label: string; empty: string }[] = [
  { key: 'today', label: 'Hari ini', empty: 'Belum ada truk terdaftar untuk hari ini.' },
  { key: 'upcoming', label: 'Mendatang', empty: 'Belum ada truk terdaftar untuk hari-hari berikutnya.' },
  { key: 'past', label: 'Sebelumnya', empty: 'Belum ada truk terdaftar di rentang ini sebelum hari ini.' },
]

/** Satu format tanggal: 'Jumat, 27 Nov' (formatTanggal tanpa tahun; tahun berjalan). */
const shortDate = (d: string) => formatTanggal(d).replace(/ \d{4}$/, '')

const STATUS_TONE: Record<BookingStatus, { cls: string; icon: LucideIcon }> = {
  terjadwal: { cls: 'text-ink-2', icon: Clock },
  tiba: { cls: 'font-medium text-ink', icon: MapPin },
  selesai: { cls: 'text-ink', icon: Check },
  tidak_datang: { cls: 'text-muted', icon: X },
}

/** Status booking sebagai teks tenang: ikon 16 + kata (bukan kapsul). */
function StatusChip({ status }: { status: BookingStatus }) {
  const t = STATUS_TONE[status]
  const Icon = t.icon
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap ${t.cls}`}>
      <Icon aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
      <span data-testid="booking-status">{BOOKING_STATUS[status].word}</span>
    </span>
  )
}

function WaCell({ row, busy, locked, onResend }: { row: Row; busy: boolean; locked: boolean; onResend: () => void }) {
  const word = WA_STATUS[row.waStatus] ?? row.waStatus
  const failed = row.waStatus === 'gagal'
  return (
    <span className="flex flex-col items-start gap-1">
      <span className={`inline-flex items-center gap-1.5 text-[13px] ${failed ? 'font-medium text-ink' : 'text-ink-2'}`}>
        {(() => {
          const Icon = failed ? TriangleAlert : row.waStatus === 'terkirim' ? Check : Clock
          return <Icon aria-hidden size={16} strokeWidth={1.5} className={failed ? 'text-ink' : 'text-muted'} />
        })()}
        {word}
      </span>
      {failed && row.editable ? (
        <button type="button" disabled={locked} onClick={onResend} className={smallBtn}>
          {busy ? 'Mengirim…' : 'Kirim ulang'}
        </button>
      ) : null}
    </span>
  )
}

const smallBtn = 'inline-flex h-8 items-center whitespace-nowrap rounded-control bg-card px-3 text-[12px] font-medium text-ink ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const primaryBtn = 'inline-flex h-8 items-center whitespace-nowrap rounded-control bg-ink px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#2a2d31] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function Actions({ row, busy, locked, onStatus }: { row: Row; busy: string | null; locked: boolean; onStatus: (to: BookingStatus) => void }) {
  if (!row.editable) return <span className="text-[13px] text-muted"><span aria-hidden>—</span><span className="sr-only">Data contoh, tidak bisa diubah</span></span>
  const acts = nextActions(row.status)
  if (!acts.length) return <span className="text-[12px] text-muted">Tidak ada tindakan</span>
  return (
    <span className="flex flex-wrap gap-1.5">
      {acts.map((a, i) => (
        <button key={a.to} type="button" disabled={locked} onClick={() => onStatus(a.to)} className={i === 0 ? primaryBtn : smallBtn}>
          {busy === a.to ? 'Menyimpan…' : a.label}
        </button>
      ))}
    </span>
  )
}

const thumbCls = 'block h-10 w-14 overflow-hidden rounded-control bg-raised ring-1 ring-hairline-strong transition-shadow hover:ring-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

/** Foto sopir (sudah 3 nada) atau, untuk data contoh tanpa foto, ilustrasi vektor truk dengan platnya. */
function Thumb({ row, onOpen }: { row: Row; onOpen: (e: React.MouseEvent<HTMLButtonElement>) => void }) {
  if (!row.photoTruckKey) {
    return (
      <button type="button" aria-label={`Lihat ilustrasi truk ${row.plate}`} onClick={onOpen} className={thumbCls}>
        <TruckIllustration plate={row.plate} className="size-full" />
      </button>
    )
  }
  return (
    <button type="button" aria-label={`Lihat foto truk ${row.plate}`} onClick={onOpen} className={thumbCls}>
      {/* eslint-disable-next-line @next/next/no-img-element -- foto privat lewat API, ukuran tetap */}
      <img src={`/api/photos/${encodeURIComponent(row.photoTruckKey)}`} alt={`Foto truk ${row.plate}`} width={56} height={40} loading="lazy" className="size-full object-cover" />
    </button>
  )
}

/**
 * Log Gate-In: tab hari ini / mendatang / sebelumnya, ubah status & kirim ulang WA lewat API lalu refresh.
 * Server hanya mengirim jumlah per tab + 10 baris pertama tiap tab; "Tampilkan 10 lagi" mengambil sisanya dari
 * GET /api/gate-log (scope dari cookie, nomor tetap disamarkan). Satu tabel: di layar < lg tiap baris
 * ditata ulang jadi kartu lewat CSS (`.gate-log` di globals.css), bukan markup kedua.
 */
export function GateInLog({ counts, initial, filters, className = '' }: {
  counts: Record<TabKey, number>; initial: Record<TabKey, Row[]>; filters: TowerFilters; className?: string
}) {
  const router = useRouter()
  const [tab, setTab] = useState<TabKey>('today')
  const [extra, setExtra] = useState<Record<TabKey, Row[]>>(NO_EXTRA)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string | null>(null)
  // `busy` bertahan sampai data hasil router.refresh() tiba (props `initial` berganti),
  // jadi tombol tidak aktif lagi selama status lama masih tampil.
  const [busy, setBusy] = useState<{ id: string; what: string } | null>(null)
  const [error, setError] = useState<{ id: string; msg: string } | null>(null)
  const [pending, startTransition] = useTransition()
  const [seen, setSeen] = useState(initial)
  if (seen !== initial) {
    setSeen(initial)
    setBusy(null)
  }
  // filter berganti → baris tambahan milik filter lama dibuang
  const filterKey = `${filters.warehouse}|${filters.rangeDays}`
  const [seenFilter, setSeenFilter] = useState(filterKey)
  if (seenFilter !== filterKey) {
    setSeenFilter(filterKey)
    setExtra(NO_EXTRA)
  }
  const [photo, setPhoto] = useState<PhotoTarget | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({ today: null, upcoming: null, past: null })

  const seenIds = new Set(initial[tab].map((r) => r.id))
  const visible = [...initial[tab], ...extra[tab].filter((r) => !seenIds.has(r.id))]
  const total = counts[tab]

  const fetchRows = async (t: TabKey, offset: number, limit: number): Promise<Row[]> => {
    const q = new URLSearchParams({ tab: t, offset: String(offset), limit: String(limit) })
    if (filters.warehouse !== 'ALL') q.set('gudang', filters.warehouse)
    q.set('rentang', String(filters.rangeDays))
    const res = await fetch(`/api/gate-log?${q}`, { cache: 'no-store' })
    if (!res.ok) throw new Error(String(res.status))
    return ((await res.json()) as { rows: Row[] }).rows
  }

  const loadMore = async () => {
    if (loadingMore) return
    setLoadingMore(true)
    setMoreError(null)
    const t = tab
    try {
      const rows = await fetchRows(t, initial[t].length + extra[t].length, PAGE)
      setExtra((cur) => ({ ...cur, [t]: [...cur[t], ...rows] }))
    } catch {
      setMoreError('Gagal memuat baris berikutnya. Coba lagi.')
    } finally {
      setLoadingMore(false)
    }
  }

  const post = (row: Row, what: string, url: string, body?: object) => {
    if (busy || pending) return
    setBusy({ id: row.id, what })
    setError(null)
    const t = tab
    const more = extra[t].length
    startTransition(async () => {
      try {
        const res = await fetch(url, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
        })
        if (!res.ok) {
          const data = await res.json().catch(() => null) as { message?: string } | null
          const msg = res.status === 409 && data?.message ? data.message
            : res.status === 404 ? 'Booking ini tidak bisa diubah dari sesi Anda.' : 'Gagal menyimpan. Coba lagi.'
          setError({ id: row.id, msg })
        }
        // baris yang dimuat lewat "Tampilkan lagi" tidak ikut router.refresh(): ambil ulang potongan yang sama
        if (more > 0) {
          const rows = await fetchRows(t, PAGE, more).catch(() => null)
          if (rows) setExtra((cur) => ({ ...cur, [t]: rows }))
        }
        startTransition(() => router.refresh())
      } catch {
        setError({ id: row.id, msg: 'Koneksi terputus. Coba lagi.' })
        setBusy(null)
      }
    })
  }
  const setStatus = (row: Row, to: BookingStatus) => post(row, to, `/api/bookings/${row.id}/status`, { status: to })
  const resend = (row: Row) => post(row, 'resend', `/api/bookings/${row.id}/resend`)
  const openPhoto = (row: Row) => (e: React.MouseEvent<HTMLButtonElement>) => {
    opener.current = e.currentTarget
    setPhoto({
      plate: row.plate, truckKey: row.photoTruckKey, docKey: row.photoDocKey,
      caption: `Gudang ${row.warehouseName} · ${formatTanggal(row.date)} · slot ${row.slotWindow}`,
    })
  }

  const pick = (next: TabKey) => {
    setTab(next)
    setExtra(NO_EXTRA)
    setMoreError(null)
  }
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = TABS[(i + dir + TABS.length) % TABS.length].key
    pick(next)
    tabRefs.current[next]?.focus()
  }

  const rowBusy = (r: Row) => (busy?.id === r.id ? busy.what : null)
  const locked = busy !== null || pending
  const rowError = (r: Row) => (error?.id === r.id ? <p role="alert" className="mt-1 text-[12px] text-ink">{error.msg}</p> : null)
  const hasLocked = visible.some((r) => !r.editable)
  const shownNote = `Menampilkan ${visible.length} dari ${total} truk.`
  const lockedNote = 'Data contoh dari seed bersama (baris tanpa tombol) tidak bisa diubah; booking Anda dari portal sopir bisa diubah.'
  const allEmpty = counts.today + counts.upcoming + counts.past === 0

  return (
    <Card id="gate-in" aria-labelledby="gate-in-title" className={`flex flex-col ${className}`}>
      <PanelHead
        title="Log gate-in"
        titleId="gate-in-title"
        plain={TERMS.gate.plain}
        hint={TERMS.gate.hint}
        info={<TermInfo term="gate" />}
      />

      {allEmpty ? (
        <div className="mt-4 flex flex-1 items-center rounded-card border border-dashed border-hairline-strong p-6">
          <p className="text-[14px] text-ink-2">Belum ada truk terdaftar di rentang ini.</p>
        </div>
      ) : (
        <>
          <div className="-mx-1 mt-4 max-w-full overflow-x-auto px-1 py-1">
          <div role="tablist" aria-label="Periode log" className="inline-flex h-9 w-max items-center gap-0.5 rounded-control bg-card p-0.5 whitespace-nowrap ring-1 ring-hairline-strong ring-inset">
            {TABS.map((t, i) => {
              const on = tab === t.key
              return (
                <button
                  key={t.key}
                  ref={(el) => { tabRefs.current[t.key] = el }}
                  type="button"
                  role="tab"
                  id={`gate-tab-${t.key}`}
                  aria-selected={on}
                  aria-controls="gate-panel"
                  tabIndex={on ? 0 : -1}
                  onKeyDown={(e) => onTabKey(e, i)}
                  onClick={() => pick(t.key)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] px-3 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    on ? 'bg-lime font-medium text-ink' : 'text-ink-2 hover:bg-raised hover:text-ink'
                  }`}
                >
                  {t.label}
                  <span className={`tabular-nums ${on ? 'text-ink/60' : 'text-muted'}`}>{counts[t.key]}</span>
                </button>
              )
            })}
          </div>
          </div>

          <div role="tabpanel" id="gate-panel" aria-labelledby={`gate-tab-${tab}`} className="mt-3 flex flex-1 flex-col">
            {total === 0 ? (
              <p className="rounded-card border border-dashed border-hairline-strong p-6 text-[14px] text-ink-2">
                {TABS.find((t) => t.key === tab)!.empty}
              </p>
            ) : (
              <>
                <table className="gate-log w-full text-left text-[13px]">
                  <caption className="caption-bottom pt-3 text-left text-[12px] leading-4 text-muted">
                    {shownNote}{hasLocked ? ` ${lockedNote}` : ''}
                  </caption>
                  <thead className="text-[12px] text-muted max-lg:sr-only">
                    <tr className="border-b border-hairline">
                      <th scope="col" className="py-2.5 pr-2 pl-0 font-normal">Tanggal · slot</th>
                      <th scope="col" className="px-2 font-normal">Gudang</th>
                      <th scope="col" className="px-2 font-normal">Plat · Gate Pass</th>
                      <th scope="col" className="px-2 font-normal">Sopir · No. WA</th>
                      <th scope="col" className="px-2 font-normal">Foto</th>
                      <th scope="col" className="px-2 font-normal">Status</th>
                      <th scope="col" className="px-2 font-normal">WhatsApp</th>
                      <th scope="col" className="py-2.5 pr-0 pl-2 font-normal">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.id} className="border-b border-hairline align-middle transition-colors last:border-b-0 lg:hover:bg-page">
                        <td data-c="when" className="py-2.5 pr-2 pl-0 text-ink-2 tabular-nums lg:whitespace-nowrap">
                          <span className="whitespace-nowrap lg:block lg:text-ink">{shortDate(r.date)}</span>
                          <span aria-hidden className="lg:hidden"> · </span>
                          <span className="lg:block lg:text-[12px] lg:text-muted"><span className="whitespace-nowrap">{r.slotWindow}</span><span className="max-lg:hidden"> WIB</span></span>
                        </td>
                        <td data-c="where" className="px-2 text-ink-2 lg:text-ink">{r.warehouseName}</td>
                        <td data-c="plat" className="px-2 whitespace-nowrap">
                          <span className="block font-medium text-ink max-lg:text-[14px]">{r.plate}</span>
                          <span className="block text-[12px] text-muted tabular-nums max-lg:hidden">{r.gatePass}</span>
                        </td>
                        <td data-c="drv" className="px-2 text-[12px] text-muted lg:text-[13px]">
                          <span className="whitespace-nowrap lg:block lg:text-ink">{r.driverName}</span>
                          <span aria-hidden className="lg:hidden"> · </span>
                          <span className="whitespace-nowrap tabular-nums lg:block lg:text-[12px]">{r.phoneMasked}</span>
                          <span aria-hidden className="lg:hidden"> · </span>
                          <span className="whitespace-nowrap tabular-nums lg:hidden">Gate Pass {r.gatePass}</span>
                        </td>
                        <td data-c="foto" className="px-2 py-2"><Thumb row={r} onOpen={openPhoto(r)} /></td>
                        <td data-c="status" className="px-2"><StatusChip status={r.status} /></td>
                        <td data-c="wa" className="px-2">
                          <span className="flex items-center gap-2 text-[12px] text-muted lg:block">
                            <span className="lg:hidden">WA:</span>
                            <WaCell row={r} busy={rowBusy(r) === 'resend'} locked={locked} onResend={() => resend(r)} />
                          </span>
                        </td>
                        <td data-c="aksi" className="py-2 pr-0 pl-2">
                          <Actions row={r} busy={rowBusy(r)} locked={locked} onStatus={(to) => setStatus(r, to)} />
                          {rowError(r)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {visible.length < total || moreError ? (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-3 text-[12px] text-muted">
                    {moreError ? <p role="alert" className="text-ink">{moreError}</p> : null}
                    {visible.length < total ? (
                      <button type="button" onClick={loadMore} disabled={loadingMore} className={smallBtn}>
                        {loadingMore ? 'Memuat…' : `Tampilkan ${Math.min(PAGE, total - visible.length)} lagi`}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </>
      )}
      <PhotoModal photo={photo} onClose={() => { setPhoto(null); opener.current?.focus() }} />
    </Card>
  )
}
