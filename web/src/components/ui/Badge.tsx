import type { ChangeBadge } from '@/lib/change'

function Arrow({ direction }: { direction: ChangeBadge['direction'] }) {
  if (direction === 'flat') {
    return <svg aria-hidden viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2.5 6h7" /></svg>
  }
  return (
    <svg aria-hidden viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {direction === 'up' ? <path d="M3.5 8.5 8.5 3.5M4.5 3.5h4v4" /> : <path d="M3.5 3.5 8.5 8.5M8.5 4.5v4h-4" />}
    </svg>
  )
}

const TONE: Record<ChangeBadge['tone'], string> = {
  good: 'bg-lime text-ink',
  neutral: 'bg-black/[0.05] text-neutral-700',
  bad: 'bg-black/[0.05] text-neutral-700',
}
const WORD = { up: 'naik', down: 'turun', flat: '' } as const

/** Badge perubahan kecil; lime hanya bila membaik. */
export function Badge({ change, label }: { change: ChangeBadge; label: string }) {
  const sr = change.direction === 'flat' ? `${label}: tetap` : `${label}: ${WORD[change.direction]} ${change.text}`
  return (
    <span title={sr} className={`inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[12px] font-medium tabular-nums ${TONE[change.tone]}`}>
      <Arrow direction={change.direction} />
      <span aria-hidden>{change.text}</span>
      <span className="sr-only">{sr}</span>
    </span>
  )
}

/** Kapsul info netral (bukan perubahan), mis. "49 batch". */
export function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-6 items-center rounded-full bg-black/[0.05] px-2 text-[12px] font-medium text-neutral-700 tabular-nums">
      {children}
    </span>
  )
}
