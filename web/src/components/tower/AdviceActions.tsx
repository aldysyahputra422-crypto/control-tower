'use client'

import { createContext, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { Check, Clock } from 'lucide-react'
import {
  STEP_WORD, formatActionTime, handledCount, statusOf, stepsOf, type AdviceLogEntry, type AdviceStep,
} from '@/lib/advice/view'
import type { TowerFilters } from '@/lib/queries/filters'

export type ExecutorOption = { id: string; label: string }

type Ctx = {
  log: AdviceLogEntry[]
  keys: string[]
  today: string
  busy: string | null
  errors: Record<string, string>
  record: (key: string, status: AdviceStep, actor: { id: string; label: string }) => Promise<boolean>
}

const AdviceCtx = createContext<Ctx | null>(null)
const useAdvice = () => {
  const c = useContext(AdviceCtx)
  if (!c) throw new Error('AdviceActions di luar provider')
  return c
}

/** Log "dikerjakan/selesai" sesi ini untuk saran yang tampil; simpan optimistis, batalkan bila server menolak. */
export function AdviceActionsProvider({ initial, keys, today, filters, children }: {
  initial: AdviceLogEntry[]; keys: string[]; today: string; filters: TowerFilters; children: ReactNode
}) {
  const [log, setLog] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const record: Ctx['record'] = async (key, status, actor) => {
    if (busy) return false
    const optimistic: AdviceLogEntry = { adviceKey: key, status, actor: actor.id, actorLabel: actor.label, at: new Date().toISOString() }
    setBusy(key)
    setErrors((cur) => {
      const next = { ...cur }
      delete next[key]
      return next
    })
    setLog((cur) => [...cur, optimistic])
    const rollback = (msg: string) => {
      setLog((cur) => cur.filter((e) => e !== optimistic))
      setErrors((cur) => ({ ...cur, [key]: msg }))
    }
    try {
      const res = await fetch('/api/advice-actions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adviceKey: key, status, actor: actor.id, gudang: filters.warehouse, rentang: String(filters.rangeDays) }),
      })
      const data = await res.json().catch(() => null) as { action?: AdviceLogEntry; message?: string } | null
      if (!res.ok || !data?.action) {
        rollback(data?.message ?? 'Gagal menyimpan. Coba lagi.')
        return false
      }
      setLog((cur) => cur.map((e) => (e === optimistic ? data.action! : e)))
      return true
    } catch {
      rollback('Koneksi terputus. Coba lagi.')
      return false
    } finally {
      setBusy(null)
    }
  }

  return <AdviceCtx.Provider value={{ log, keys, today, busy, errors, record }}>{children}</AdviceCtx.Provider>
}

/** Satu baris di atas daftar: "2 dari 6 saran sudah ditangani · 1 selesai". */
export function AdviceCount() {
  const { log, keys } = useAdvice()
  const c = handledCount(log, keys)
  if (!c.total) return null
  return (
    <p data-testid="advice-count" aria-live="polite" className="mt-3 text-[13px] leading-5 text-ink-2 tabular-nums">
      <span className="font-medium text-ink">{c.handled} dari {c.total}</span> saran sudah ditangani
      {c.done ? <span className="text-muted"> · {c.done} selesai</span> : null}
    </p>
  )
}

export const smallBtn = 'inline-flex h-8 items-center whitespace-nowrap rounded-control bg-card px-3 text-[12px] font-medium text-ink ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
export const primaryBtn = 'inline-flex h-8 items-center whitespace-nowrap rounded-control bg-ink px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#2a2d31] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

/** Pilih pelaksana (radio) + Simpan / Batal; Esc membatalkan. Dipakai saran tindakan dan tahan lot. */
export function ExecutorChooser({ legend, executors, pick, onPick, onConfirm, onCancel, disabled, firstRef }: {
  legend: string; executors: ExecutorOption[]; pick: string; onPick: (id: string) => void
  onConfirm: () => void; onCancel: () => void; disabled?: boolean; firstRef?: RefObject<HTMLInputElement | null>
}) {
  const id = useId()
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onCancel() }
  }
  return (
    <fieldset onKeyDown={onKey} className="min-w-0">
      <legend className="text-[12px] leading-4 font-medium text-ink">{legend}</legend>
      <div className="mt-1.5 flex flex-col gap-1">
        {executors.map((e, i) => (
          <label key={e.id} className="flex cursor-pointer items-center gap-2 text-[13px] leading-5 text-ink-2 has-checked:text-ink">
            <input
              ref={i === 0 ? firstRef : undefined}
              type="radio" name={`pelaksana-${id}`} value={e.id} checked={pick === e.id}
              onChange={() => onPick(e.id)}
              className="size-4 accent-ink"
            />
            {e.label}
          </label>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={onConfirm} disabled={disabled || !pick} className={primaryBtn}>Simpan</button>
        <button type="button" onClick={onCancel} className={smallBtn}>Batal</button>
      </div>
    </fieldset>
  )
}

/** Baris status di bawah satu saran: belum → pilih pelaksana → dikerjakan → selesai, dengan riwayat ringkas. */
export function AdviceStatus({ adviceKey, executors, title }: { adviceKey: string; executors: ExecutorOption[]; title: string }) {
  const { log, today, busy, errors, record } = useAdvice()
  const [choosing, setChoosing] = useState(false)
  const [pick, setPick] = useState(executors[0]?.id ?? '')
  const focusNext = useRef(false)
  const startBtn = useRef<HTMLButtonElement>(null)
  const doneBtn = useRef<HTMLButtonElement>(null)
  const line = useRef<HTMLParagraphElement>(null)
  const firstRadio = useRef<HTMLInputElement>(null)

  const status = statusOf(log, adviceKey)
  const steps = stepsOf(log, adviceKey)
  const last = steps[steps.length - 1]
  const first = steps[0]
  const locked = busy !== null
  const error = errors[adviceKey]

  // fokus ikut pindah ke tombol/teks yang menggantikan kontrol yang baru dipakai
  useEffect(() => {
    if (!focusNext.current) return
    focusNext.current = false
    if (choosing) return firstRadio.current?.focus()
    const target = status === 'dikerjakan' ? doneBtn.current : status === null ? startBtn.current : line.current
    target?.focus()
  }, [choosing, status])

  const open = () => { focusNext.current = true; setChoosing(true) }
  const cancel = () => { focusNext.current = true; setChoosing(false) }
  const confirm = async () => {
    const e = executors.find((x) => x.id === pick)
    if (!e) return
    focusNext.current = true
    setChoosing(false)
    await record(adviceKey, 'dikerjakan', e)
  }
  const finish = async () => {
    if (!first) return
    focusNext.current = true
    await record(adviceKey, 'selesai', { id: first.actor, label: first.actorLabel })
  }

  const Icon = status === 'selesai' ? Check : Clock
  return (
    <div data-testid="advice-status" data-state={status ?? 'belum'} data-key={adviceKey} className="mt-2.5 border-t border-dashed border-hairline pt-2">
      {choosing ? (
        <ExecutorChooser
          legend="Siapa yang mengerjakan?" executors={executors} pick={pick} onPick={setPick}
          onConfirm={confirm} onCancel={cancel} disabled={locked} firstRef={firstRadio}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <p ref={line} tabIndex={-1} className="flex min-w-0 items-start gap-1.5 text-[12px] leading-4 outline-none">
            {status ? <Icon aria-hidden size={14} strokeWidth={1.75} className={`mt-px shrink-0 ${status === 'selesai' ? 'text-aman-ink' : 'text-muted'}`} /> : null}
            {status && last ? (
              <span data-testid="advice-status-line" className="min-w-0">
                <span className="font-medium text-ink">{STEP_WORD[status]}</span>
                <span className="text-ink-2"> · {last.actorLabel} · <span className="tabular-nums">{formatActionTime(last.at, today)}</span></span>
              </span>
            ) : (
              <span data-testid="advice-status-line" className="text-muted">Belum dikerjakan</span>
            )}
          </p>
          {status === null ? (
            <button ref={startBtn} type="button" onClick={open} disabled={locked} aria-label={`Tandai dikerjakan: ${title}`} className={smallBtn}>
              Tandai dikerjakan
            </button>
          ) : status === 'dikerjakan' ? (
            <button ref={doneBtn} type="button" onClick={finish} disabled={locked} aria-label={`Tandai selesai: ${title}`} className={smallBtn}>
              {busy === adviceKey ? 'Menyimpan…' : 'Tandai selesai'}
            </button>
          ) : null}
        </div>
      )}
      {status === 'selesai' && first && first !== last ? (
        <p data-testid="advice-history" className="mt-1 pl-5 text-[12px] leading-4 text-muted">
          Mulai dikerjakan {formatActionTime(first.at, today)}{first.actor !== last?.actor ? ` · ${first.actorLabel}` : ''}
        </p>
      ) : null}
      {error ? <p role="alert" className="mt-1 text-[12px] leading-4 text-kritis-ink">{error}</p> : null}
    </div>
  )
}
