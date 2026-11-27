import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import type { ChangeBadge } from '@/lib/change'

const WORD = { up: 'naik', down: 'turun', flat: '' } as const
const TONE: Record<ChangeBadge['tone'], string> = { good: 'text-ink', neutral: 'text-ink-2', bad: 'text-ink-2' }
const HINT: Record<ChangeBadge['tone'], string> = { good: 'membaik', neutral: '', bad: 'memburuk' }

/** Perubahan vs periode sebelumnya sebagai teks tenang (ikon arah + angka + kata), bukan kapsul berwarna. */
export function Badge({ change, label, against = 'vs periode lalu' }: { change: ChangeBadge; label: string; against?: string }) {
  const sr = change.direction === 'flat' ? `${label}: tetap` : `${label}: ${WORD[change.direction]} ${change.text}${HINT[change.tone] ? `, ${HINT[change.tone]}` : ''}`
  const Icon = change.direction === 'up' ? ArrowUpRight : change.direction === 'down' ? ArrowDownRight : Minus
  return (
    <span title={sr} className={`inline-flex items-center gap-1 text-[13px] whitespace-nowrap tabular-nums ${TONE[change.tone]}`}>
      <Icon aria-hidden size={16} strokeWidth={1.5} />
      <span aria-hidden>
        <span className="font-medium">{change.text}</span>
        {change.tone !== 'neutral' ? <span className="text-muted"> {HINT[change.tone]}</span> : null}
        <span className="text-muted"> {against}</span>
      </span>
      <span className="sr-only">{sr}</span>
    </span>
  )
}

/** Info netral tenang (bukan kapsul), mis. "49 batch". */
export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] text-muted tabular-nums">{children}</span>
}
