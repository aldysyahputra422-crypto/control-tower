'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition, type KeyboardEvent } from 'react'
import { Check, Clock, MapPin, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { PanelHead } from '@/components/ui/CardTitle'
import { InfoPopover } from '@/components/ui/InfoPopover'
import { formatTanggal } from '@/lib/domain/dates'
import { formatDateShort } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'
import { BOOKING_STATUS, WA_STATUS, nextActions, splitGateLog, type BookingStatus } from '@/lib/tower-view'
import { PhotoModal, type PhotoTarget } from './PhotoModal'
import { TruckIllustration } from './TruckIllustration'

type Row = TowerData['gateLog'][number]
type TabKey = 'today' | 'upcoming' | 'past'

const PAGE = 10
const TABS: { key: TabKey; label: string; empty: string }[] = [
  { key: 'today', label: 'Hari ini', empty: 'Belum ada truk terdaftar untuk hari ini.' },
  { key: 'upcoming', label: 'Mendatang', empty: 'Belum ada truk terdaftar untuk hari-hari berikutnya.' },
  { key: 'past', label: 'Sebelumnya', empty: 'Belum ada truk terdaftar di rentang ini sebelum hari ini.' },
]

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const shortDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return `${HARI[new Date(Date.UTC(y, m - 1, day)).getUTCDay()]}, ${formatDateShort(d)}`
}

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

/** Log Gate-In: tab hari ini / mendatang / sebelumnya, ubah status & kirim ulang WA lewat API lalu refresh. */
export function GateInLog({ rows, today, className = '' }: { rows: Row[]; today: string; className?: string }) {
  const router = useRouter()
  const groups = splitGateLog(rows, today)
  const [tab, setTab] = useState<TabKey>('today')
  const [shown, setShown] = useState(PAGE)
  // `busy` bertahan sampai data hasil router.refresh() tiba (props `rows` berganti),
  // jadi tombol tidak aktif lagi selama status lama masih tampil.
  const [busy, setBusy] = useState<{ id: string; what: string } | null>(null)
  const [error, setError] = useState<{ id: string; msg: string } | null>(null)
  const [pending, startTransition] = useTransition()
  const [seenRows, setSeenRows] = useState(rows)
  if (seenRows !== rows) {
    setSeenRows(rows)
    setBusy(null)
  }
  const [photo, setPhoto] = useState<PhotoTarget | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({ today: null, upcoming: null, past: null })

  const list = groups[tab]
  const visible = list.slice(0, shown)

  const post = (row: Row, what: string, url: string, body?: object) => {
    if (busy || pending) return
    setBusy({ id: row.id, what })
    setError(null)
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

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = TABS[(i + dir + TABS.length) % TABS.length].key
    setTab(next)
    setShown(PAGE)
    tabRefs.current[next]?.focus()
  }

  const rowBusy = (r: Row) => (busy?.id === r.id ? busy.what : null)
  const locked = busy !== null || pending
  const rowError = (r: Row) => (error?.id === r.id ? <p role="alert" className="mt-1 text-[12px] text-ink">{error.msg}</p> : null)
  const hasLocked = visible.some((r) => !r.editable)
  const shownNote = `Menampilkan ${visible.length} dari ${list.length} truk.`
  const lockedNote = 'Data contoh dari seed bersama (baris tanpa tombol) tidak bisa diubah; booking Anda dari portal sopir bisa diubah.'

  return (
    <Card id="gate-in" aria-labelledby="gate-in-title" className={`flex flex-col ${className}`}>
      <PanelHead
        title="Log gate-in"
        titleId="gate-in-title"
        hint="Truk yang mendaftar lewat portal sopir. Tandai saat truk tiba dan selesai bongkar."
        info={(
        <InfoPopover label="Penjelasan: Log Gate-In" title="Apa itu Log Gate-In?">
          <p>Daftar truk pemasok yang mendaftar bongkar lewat portal sopir; tiap gudang menerima maksimal 2 truk per hari.</p>
          <p>
            Surat Jalan adalah dokumen kiriman dari pabrik; nomornya dipakai sebagai kode booking. Gate Pass adalah kode masuk
            yang diterima sopir saat pendaftaran disetujui dan ditunjukkan ke satpam.
          </p>
          <p>Ubah status saat truk tiba, selesai bongkar, atau tidak datang.</p>
          <p>Foto dari sopir sudah diubah jadi gambar 3 warna di HP sopir untuk melindungi privasi; data contoh memakai ilustrasi truk.</p>
        </InfoPopover>
        )}
      />

      {rows.length === 0 ? (
        <div className="mt-4 flex flex-1 items-center rounded-card border border-dashed border-hairline-strong p-6">
          <p className="text-[14px] text-ink-2">Belum ada truk terdaftar di rentang ini.</p>
        </div>
      ) : (
        <>
          <div role="tablist" aria-label="Periode log" className="mt-4 inline-flex h-9 w-fit items-center gap-0.5 rounded-control bg-card p-0.5 ring-1 ring-hairline-strong ring-inset">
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
                  onClick={() => { setTab(t.key); setShown(PAGE) }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    on ? 'bg-lime font-medium text-ink' : 'text-ink-2 hover:bg-raised hover:text-ink'
                  }`}
                >
                  {t.label}
                  <span className={`tabular-nums ${on ? 'text-ink/60' : 'text-muted'}`}>{groups[t.key].length}</span>
                </button>
              )
            })}
          </div>

          <div role="tabpanel" id="gate-panel" aria-labelledby={`gate-tab-${tab}`} className="mt-3 flex flex-1 flex-col">
            {list.length === 0 ? (
              <p className="rounded-card border border-dashed border-hairline-strong p-6 text-[14px] text-ink-2">
                {TABS.find((t) => t.key === tab)!.empty}
              </p>
            ) : (
              <>
                {/* Tabel: layar lebar */}
                <div className="hidden lg:block">
                  <table className="w-full text-left text-[13px]">
                    <caption className="caption-bottom pt-3 text-left text-[12px] leading-4 text-muted">
                      {shownNote}{hasLocked ? ` ${lockedNote}` : ''}
                    </caption>
                    <thead className="text-[12px] text-muted">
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
                        <tr key={r.id} className="border-b border-hairline align-middle transition-colors last:border-b-0 hover:bg-page">
                          <td className="py-2.5 pr-2 pl-0 whitespace-nowrap tabular-nums">
                            <span className="block text-ink">{shortDate(r.date)}</span>
                            <span className="block text-[12px] text-muted">{r.slotWindow}</span>
                          </td>
                          <td className="px-2 text-ink">{r.warehouseName}</td>
                          <td className="px-2 whitespace-nowrap">
                            <span className="block font-medium text-ink">{r.plate}</span>
                            <span className="block text-[11px] text-muted tabular-nums">{r.gatePass}</span>
                          </td>
                          <td className="px-2">
                            <span className="block whitespace-nowrap text-ink">{r.driverName}</span>
                            <span className="block text-[12px] text-muted tabular-nums">{r.phoneMasked}</span>
                          </td>
                          <td className="px-2 py-2"><Thumb row={r} onOpen={openPhoto(r)} /></td>
                          <td className="px-2"><StatusChip status={r.status} /></td>
                          <td className="px-2"><WaCell row={r} busy={rowBusy(r) === 'resend'} locked={locked} onResend={() => resend(r)} /></td>
                          <td className="py-2 pr-0 pl-2">
                            <Actions row={r} busy={rowBusy(r)} locked={locked} onStatus={(to) => setStatus(r, to)} />
                            {rowError(r)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Kartu bertumpuk: tablet & HP */}
                <ul className="flex flex-col divide-y divide-hairline lg:hidden">
                  {visible.map((r) => (
                    <li key={r.id} className="py-4 first:pt-1">
                      <div className="flex items-start gap-3">
                        <Thumb row={r} onOpen={openPhoto(r)} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[14px] font-medium text-ink">{r.plate}</span>
                            <StatusChip status={r.status} />
                          </div>
                          <p className="mt-0.5 text-[13px] text-ink-2 tabular-nums">
                            {r.warehouseName} · {shortDate(r.date)} · {r.slotWindow}
                          </p>
                          <p className="text-[12px] text-muted tabular-nums">
                            {r.driverName} · {r.phoneMasked} · {r.gatePass}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-[12px] text-muted">
                          WA: <WaCell row={r} busy={rowBusy(r) === 'resend'} locked={locked} onResend={() => resend(r)} />
                        </span>
                        <Actions row={r} busy={rowBusy(r)} locked={locked} onStatus={(to) => setStatus(r, to)} />
                      </div>
                      {rowError(r)}
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[12px] text-muted">
                  <span className="tabular-nums lg:hidden">{shownNote}{hasLocked ? ` ${lockedNote}` : ''}</span>
                  {shown < list.length ? (
                    <button type="button" onClick={() => setShown((s) => s + PAGE)} className={smallBtn}>
                      Tampilkan {Math.min(PAGE, list.length - shown)} lagi
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </>
      )}
      <PhotoModal photo={photo} onClose={() => { setPhoto(null); opener.current?.focus() }} />
    </Card>
  )
}
