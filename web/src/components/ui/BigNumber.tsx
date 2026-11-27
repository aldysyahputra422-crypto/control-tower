import type { ReactNode } from 'react'

type Size = 'key' | 'row'
const SIZE: Record<Size, { num: string; aff: string }> = {
  key: { num: 'text-[28px] leading-8 tracking-[-0.01em]', aff: 'text-[16px]' },
  row: { num: 'text-[20px] leading-7', aff: 'text-[13px]' },
}

/** Angka utama: 500, tabular. "Rp" dan satuan sama tebal, lebih kecil dan lebih redup. */
export function BigNumber({ value, prefix, unit, size = 'key', testId, dataRp }: {
  value: ReactNode; prefix?: string; unit?: string; size?: Size; testId?: string; dataRp?: number
}) {
  const s = SIZE[size]
  return (
    <p data-testid={testId} data-rp={dataRp} className="flex items-baseline gap-1 font-medium whitespace-nowrap text-ink tabular-nums">
      {prefix ? <><span className={`${s.aff} text-muted`}>{prefix}</span>{' '}</> : null}
      <span className={s.num}>{value}</span>
      {unit ? <>{' '}<span className={`${s.aff} text-muted`}>{unit}</span></> : null}
    </p>
  )
}
