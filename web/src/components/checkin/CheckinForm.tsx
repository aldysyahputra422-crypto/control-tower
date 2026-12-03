'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatTanggal } from '@/lib/domain/dates'
import { formatPlateInput, normalizePlate, plateError } from '@/lib/domain/plate'
import { PhotoInput, type PhotoValue } from './PhotoInput'
import { QuotaHint } from './QuotaHint'
import { ResultAccepted } from './ResultAccepted'
import { ResultRejected } from './ResultRejected'
import type { AcceptedBooking, Alternative, DemoCode, FieldName, WaInfo, WarehouseOption } from './types'
import { CardTitle } from '@/components/ui/CardTitle'
import { TermInfo } from '@/components/ui/TermInfo'
import { TERMS } from '@/lib/tower-view'
import { Chevron, btnPrimary } from './ui'

type Values = {
  driverName: string; phone: string; warehouseCode: string; date: string; plate: string; sjCode: string
}

type Result =
  | { kind: 'accepted'; booking: AcceptedBooking; wa: WaInfo; duplicate: boolean; plate: string }
  | { kind: 'rejected'; warehouseName: string; date: string; alternatives: Alternative[]; wa: WaInfo }

type Errors = Partial<Record<FieldName, string>>

const REASON_FIELD: Record<string, FieldName> = {
  sj_not_found: 'sjCode', sj_other_warehouse: 'sjCode', sj_date_mismatch: 'sjCode', sj_used: 'sjCode',
  plate_invalid: 'plate', plate_duplicate: 'plate', date_out_of_range: 'date', phone_invalid: 'phone', photo_invalid: 'photoTruck',
}
const FIELD_ORDER: FieldName[] = ['driverName', 'phone', 'warehouseCode', 'date', 'plate', 'sjCode', 'photoTruck', 'photoDoc']
const FIELD_ID: Record<FieldName, string> = {
  driverName: 'f-nama', phone: 'f-wa', warehouseCode: 'f-gudang', date: 'f-tanggal',
  plate: 'f-plat', sjCode: 'f-kode', photoTruck: 'f-foto-truk', photoDoc: 'f-foto-sj',
}

const upper = (s: string) => s.toUpperCase()

const inputCls = (err?: string) =>
  `block h-[52px] w-full rounded-2xl bg-card-muted px-4 text-[16px] text-ink placeholder:text-neutral-500 ring-1 ring-inset transition-shadow focus:bg-card focus:outline-2 focus:outline-offset-0 focus:outline-ink ${err ? 'ring-merah' : 'ring-black/[0.06]'}`

function Field({
  name, label, error, hint, info, children,
}: { name: FieldName; label: string; error?: string; hint?: React.ReactNode; info?: React.ReactNode; children: React.ReactNode }) {
  const id = FIELD_ID[name]
  return (
    <div>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="block text-[14px] font-medium text-ink">{label}</label>
        {info}
      </div>
      <div className="mt-2">{children}</div>
      {hint}
      <p id={`${id}-error`} aria-live="polite" className={`text-[14px] text-merah ${error ? 'mt-1.5' : ''}`}>{error ?? ''}</p>
    </div>
  )
}

const aria = (name: FieldName, error?: string) => ({
  id: FIELD_ID[name],
  name,
  'aria-invalid': error ? true : undefined,
  'aria-describedby': `${FIELD_ID[name]}-error`,
})

export function CheckinForm({
  warehouses, today, maxDate, demo,
}: { warehouses: WarehouseOption[]; today: string; maxDate: string; demo: boolean }) {
  const [v, setV] = useState<Values>({ driverName: '', phone: '', warehouseCode: '', date: today, plate: '', sjCode: '' })
  const [truck, setTruck] = useState<PhotoValue>(null)
  const [doc, setDoc] = useState<PhotoValue>(null)
  const [busyPhotos, setBusyPhotos] = useState(0)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [sjHint, setSjHint] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [quotaKey, setQuotaKey] = useState(0)
  const [codes, setCodes] = useState<DemoCode[] | null>(demo ? null : [])
  const topRef = useRef<HTMLDivElement>(null)

  const cobaDone = useRef(false)
  const loadCodes = useCallback(() => {
    if (!demo) return
    fetch('/api/demo-codes', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((j: DemoCode[]) => {
        const list = Array.isArray(j) ? j : []
        setCodes(list)
        // ?coba=<kode gudang>: isi satu kali dari kode demo yang masih tersedia; bila tak ada, form dibiarkan kosong
        if (cobaDone.current) return
        cobaDone.current = true
        const coba = new URLSearchParams(window.location.search).get('coba')
        const match = coba ? list.find((c) => c.warehouseCode === coba) : undefined
        if (match) setV((p) => ({ ...p, warehouseCode: match.warehouseCode, date: match.date, sjCode: match.sjCode }))
      })
      .catch(() => setCodes([]))
  }, [demo])
  useEffect(() => { loadCodes() }, [loadCodes])

  const whName = (code: string) => warehouses.find((w) => w.code === code)?.name ?? code

  function set<K extends keyof Values>(k: K, value: Values[K]) {
    setV((p) => ({ ...p, [k]: value }))
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e))
  }

  const toTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    topRef.current?.focus({ preventScroll: true })
  }

  function pickDemo(c: DemoCode) {
    setV((p) => ({ ...p, warehouseCode: c.warehouseCode, date: c.date, sjCode: c.sjCode }))
    setErrors((e) => ({ ...e, warehouseCode: undefined, date: undefined, sjCode: undefined }))
    setNotice(null); setFormError(null); setSjHint(null)
  }

  function pickAlternative(a: Alternative) {
    setErrors({}); setFormError(null)
    setResult(null)
    setQuotaKey((k) => k + 1)
    if (a.kind === 'utama') {
      // surat jalan yang sama tetap sah (jendela rencana −1 s.d. +3 hari)
      setV((p) => ({ ...p, warehouseCode: a.warehouseCode, date: a.date }))
      setSjHint(null)
      setNotice(`Jadwal diganti ke ${formatTanggal(a.date)}. Tekan Daftar sekarang.`)
      requestAnimationFrame(toTop)
    } else {
      // gudang lain → surat jalan lama tidak berlaku
      setV((p) => ({ ...p, warehouseCode: a.warehouseCode, date: a.date, sjCode: '' }))
      setSjHint('Gudang lain butuh surat jalan baru dari admin logistik.')
      setNotice(null)
      requestAnimationFrame(() => {
        const el = document.getElementById(FIELD_ID.sjCode)
        el?.focus({ preventScroll: true })
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    }
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!v.driverName.trim()) e.driverName = 'Isi nama sopir.'
    if (!v.phone.trim()) e.phone = 'Isi nomor WhatsApp.'
    else if (v.phone.replace(/\D/g, '').length < 9) e.phone = 'Nomor WhatsApp tidak valid.'
    if (!v.warehouseCode) e.warehouseCode = 'Pilih gudang tujuan.'
    if (!v.date) e.date = 'Pilih tanggal datang.'
    else if (v.date < today || v.date > maxDate) e.date = 'Tanggal harus antara hari ini dan 14 hari ke depan.'
    const pe = plateError(v.plate)
    if (pe) e.plate = pe
    if (!v.sjCode.trim()) e.sjCode = 'Isi kode booking dari surat jalan.'
    if (!truck) e.photoTruck = 'Foto truk wajib diunggah.'
    return e
  }

  function focusFirst(e: Errors) {
    const first = FIELD_ORDER.find((f) => e[f])
    if (!first) return
    const el = document.getElementById(FIELD_ID[first])
    if (!el) return
    el.focus({ preventScroll: true })
    // input foto tersembunyi: gulir ke kontainernya
    ;(el.closest('div') ?? el).scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    if (submitting || busyPhotos > 0) return
    setFormError(null); setNotice(null)
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) { focusFirst(e); return }

    const fd = new FormData()
    for (const [k, val] of Object.entries(v)) fd.append(k, k === 'plate' ? normalizePlate(val) : val.trim())
    fd.append('photoTruck', truck!)
    if (doc) fd.append('photoDoc', doc)

    setSubmitting(true)
    try {
      const res = await fetch('/api/bookings', { method: 'POST', body: fd })
      const j = await res.json().catch(() => null)
      if (!j) throw new Error('bad json')
      if (j.result === 'accepted') {
        setResult({ kind: 'accepted', booking: j.booking, wa: j.wa, duplicate: !!j.duplicate, plate: normalizePlate(v.plate) })
        setQuotaKey((k) => k + 1) // slot baru saja terpakai: sisa kuota dicek ulang
        loadCodes()
        requestAnimationFrame(toTop)
      } else if (j.result === 'rejected_quota') {
        setResult({ kind: 'rejected', warehouseName: whName(v.warehouseCode), date: v.date, alternatives: j.alternatives ?? [], wa: j.wa })
        requestAnimationFrame(toTop)
      } else if (j.result === 'invalid') {
        const field: FieldName | undefined = REASON_FIELD[j.reason] ?? (j.field as FieldName | undefined)
        if (field && FIELD_ID[field]) {
          const fe = { [field]: j.message } as Errors
          setErrors(fe)
          focusFirst(fe)
        } else setFormError(j.message ?? 'Pendaftaran gagal. Coba lagi.')
      } else if (j.result === 'rate_limited') {
        setFormError(j.message)
      } else {
        setFormError('Pendaftaran gagal. Coba lagi.')
      }
    } catch {
      setFormError('Tidak tersambung ke server. Periksa sinyal lalu coba lagi.')
    } finally {
      setSubmitting(false)
    }
  }

  function resetForNew() {
    setV((p) => ({ driverName: p.driverName, phone: p.phone, warehouseCode: '', date: today, plate: '', sjCode: '' }))
    setTruck(null); setDoc(null); setErrors({}); setNotice(null); setFormError(null); setSjHint(null)
    setResult(null)
    requestAnimationFrame(toTop)
  }

  const onBusy = (b: boolean) => setBusyPhotos((n) => Math.max(0, n + (b ? 1 : -1)))

  return (
    <div ref={topRef} tabIndex={-1} className="outline-none">
      {result?.kind === 'accepted' && (
        <ResultAccepted
          booking={result.booking} wa={result.wa} duplicate={result.duplicate} plate={result.plate}
          onNew={resetForNew} onEdit={() => { setResult(null); requestAnimationFrame(toTop) }}
        />
      )}
      {result?.kind === 'rejected' && (
        <ResultRejected
          warehouseName={result.warehouseName} date={result.date} alternatives={result.alternatives} wa={result.wa}
          onPick={pickAlternative} onBack={() => { setResult(null); requestAnimationFrame(toTop) }}
        />
      )}

      <div hidden={!!result} className="flex flex-col gap-3">
        {demo && <DemoCodes codes={codes} selected={v.sjCode} onPick={pickDemo} />}

        {notice && (
          <p role="status" className="rounded-2xl bg-card px-4 py-3 text-[14px] leading-snug text-ink ring-1 ring-inset ring-lime">
            {notice}
          </p>
        )}

        <form noValidate onSubmit={submit} className="flex flex-col gap-3" aria-label="Formulir check-in">
          <section aria-labelledby="sec-sopir" className="rounded-panel bg-card p-5">
            <CardTitle id="sec-sopir">Sopir &amp; truk</CardTitle>
            <div className="mt-5 flex flex-col gap-4">
              <Field name="driverName" label="Nama sopir" error={errors.driverName}>
                <input {...aria('driverName', errors.driverName)} className={inputCls(errors.driverName)}
                  autoComplete="name" autoCapitalize="words" placeholder="Nama lengkap"
                  value={v.driverName} onChange={(e) => set('driverName', e.target.value)} />
              </Field>
              <Field name="phone" label="No. WhatsApp" error={errors.phone}>
                <input {...aria('phone', errors.phone)} className={`${inputCls(errors.phone)} tabular-nums`}
                  type="tel" inputMode="tel" autoComplete="tel" placeholder="0812 3456 7890"
                  value={v.phone} onChange={(e) => set('phone', e.target.value)} />
              </Field>
              <Field name="plate" label="Plat nomor" error={errors.plate}>
                <input {...aria('plate', errors.plate)} className={`${inputCls(errors.plate)} tabular-nums tracking-wide`}
                  autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="L 1234 AB"
                  value={v.plate}
                  onChange={(e) => {
                    const next = formatPlateInput(e.target.value)
                    setV((p) => ({ ...p, plate: next }))
                    // salah yang sudah tampil diperbarui saat mengetik; salah baru baru muncul saat keluar kolom
                    setErrors((er) => (er.plate ? { ...er, plate: plateError(next) ?? undefined } : er))
                  }}
                  onBlur={() => {
                    if (!v.plate.trim()) return
                    const p = normalizePlate(v.plate)
                    if (p !== v.plate) setV((x) => ({ ...x, plate: p }))
                    setErrors((er) => ({ ...er, plate: plateError(p) ?? undefined }))
                  }} />
              </Field>
            </div>
          </section>

          <section aria-labelledby="sec-tujuan" className="rounded-panel bg-card p-5">
            <CardTitle id="sec-tujuan">Tujuan bongkar</CardTitle>
            <div className="mt-5 flex flex-col gap-4">
              <Field name="warehouseCode" label="Gudang tujuan" error={errors.warehouseCode}>
                <div className="relative">
                  <select {...aria('warehouseCode', errors.warehouseCode)}
                    className={`${inputCls(errors.warehouseCode)} appearance-none pr-11 ${v.warehouseCode ? '' : 'text-neutral-500'}`}
                    value={v.warehouseCode} onChange={(e) => set('warehouseCode', e.target.value)}>
                    <option value="" disabled>Pilih gudang</option>
                    {warehouses.map((w) => (
                      <option key={w.code} value={w.code} className="text-ink">
                        {w.name === w.city ? w.name : `${w.name} (${w.city})`}
                      </option>
                    ))}
                  </select>
                  <Chevron className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-neutral-500" />
                </div>
              </Field>
              <Field
                name="date" label="Tanggal datang" error={errors.date}
                hint={v.date ? <p className="mt-1.5 text-[13px] text-neutral-500 tabular-nums">{formatTanggal(v.date)}</p> : null}
              >
                <input {...aria('date', errors.date)} type="date" min={today} max={maxDate}
                  className={`${inputCls(errors.date)} appearance-none tabular-nums`}
                  value={v.date} onChange={(e) => set('date', e.target.value)} />
              </Field>
              <div className="rounded-2xl bg-card-muted px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <QuotaHint warehouse={v.warehouseCode} date={v.date} refreshKey={quotaKey} />
                  <TermInfo term="slot" align="end" />
                </div>
                <p className="mt-1 pl-4 text-[13px] text-neutral-500 tabular-nums">{TERMS.slot.hint} WIB</p>
              </div>
            </div>
          </section>

          <section aria-labelledby="sec-dok" className="rounded-panel bg-card p-5">
            <CardTitle id="sec-dok">Surat jalan &amp; foto</CardTitle>
            <div className="mt-5 flex flex-col gap-5">
              <Field
                name="sjCode" label="Kode booking (No. Surat Jalan)" error={errors.sjCode}
                info={<TermInfo term="kodeBooking" />}
                hint={<p id="f-kode-hint" className="mt-1.5 text-[13px] leading-snug text-neutral-600">{sjHint ?? TERMS.kodeBooking.hint}</p>}
              >
                <input {...aria('sjCode', errors.sjCode)} className={`${inputCls(errors.sjCode)} tabular-nums tracking-wide`}
                  autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="SJ-PDN-24117"
                  aria-describedby="f-kode-error f-kode-hint"
                  value={v.sjCode} onChange={(e) => set('sjCode', upper(e.target.value))} />
              </Field>
              <PhotoInput
                id={FIELD_ID.photoTruck} label="Foto truk & plat nomor" previewAlt="Pratinjau foto truk"
                hint="Plat nomor harus terbaca. Kamera atau galeri."
                value={truck} onChange={(f) => { setTruck(f); setErrors((e) => ({ ...e, photoTruck: undefined })) }}
                onBusy={onBusy} error={errors.photoTruck}
              />
              <PhotoInput
                id={FIELD_ID.photoDoc} label="Foto surat jalan (boleh dilewati)" previewAlt="Pratinjau foto surat jalan"
                value={doc} onChange={setDoc} onBusy={onBusy} error={errors.photoDoc}
              />
            </div>
          </section>

          <p aria-live="assertive" role="alert" className={formError ? 'rounded-2xl bg-card px-4 py-3 text-[14px] text-merah ring-1 ring-inset ring-merah/40' : 'sr-only'}>
            {formError ?? ''}
          </p>

          <button type="submit" disabled={submitting || busyPhotos > 0} className={`${btnPrimary} mt-1`}>
            {submitting ? 'Mengirim…' : busyPhotos > 0 ? 'Memproses foto…' : 'Daftar sekarang'}
          </button>
          <p className="px-2 text-center text-[13px] leading-snug text-neutral-500">
            Konfirmasi dan kode Gate Pass (kode masuk untuk satpam) dikirim ke WhatsApp Anda.
          </p>
        </form>
      </div>
    </div>
  )
}

function DemoCodes({ codes, selected, onPick }: { codes: DemoCode[] | null; selected: string; onPick: (c: DemoCode) => void }) {
  return (
    <div>
      <section aria-labelledby="demo-title" className="rounded-panel bg-card p-5">
        <div className="flex items-baseline justify-between gap-3">
          <CardTitle id="demo-title">Coba kode ini</CardTitle>
          <span className="text-[13px] text-neutral-500">Mode demo</span>
        </div>
        <p className="mt-1.5 text-[14px] leading-snug text-neutral-500">Ketuk satu kode untuk mengisi gudang, tanggal, dan kode booking.</p>
        {codes === null ? (
          <div aria-hidden className="mt-3 flex flex-col gap-2">
            {[0, 1, 2].map((i) => <div key={i} className="h-[60px] animate-pulse rounded-2xl bg-card-muted" />)}
          </div>
        ) : codes.length === 0 ? (
          <p className="mt-3 text-[14px] text-neutral-600">Semua kode demo sudah dipakai di sesi ini. Data kembali normal besok.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {codes.map((c) => {
              const on = selected === c.sjCode
              return (
                <li key={c.sjCode}>
                  <button
                    type="button" aria-pressed={on} onClick={() => onPick(c)}
                    className={`flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${on ? 'bg-ink text-white' : 'bg-card-muted text-ink hover:bg-[#EFEFF1]'}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium tabular-nums tracking-wide">{c.sjCode}</span>
                      <span className={`mt-0.5 block text-[13px] tabular-nums ${on ? 'text-white/70' : 'text-neutral-500'}`}>
                        Gudang {c.warehouseName} · {formatTanggal(c.date)}
                      </span>
                    </span>
                    {on
                      ? <span className="text-[13px] text-lime">Terisi</span>
                      : <Chevron className="text-neutral-400" />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <p className="mt-2.5 px-2 text-[13px] text-neutral-500">Data hanya untuk demo dan dihapus setiap hari.</p>
    </div>
  )
}
