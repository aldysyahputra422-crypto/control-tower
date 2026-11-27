import type { ReactNode } from 'react'

type Size = 'xl' | 'lg' | 'md'
const SIZE: Record<Size, { num: string; aff: string }> = {
  xl: { num: 'text-[44px] leading-none tracking-[-0.03em]', aff: 'text-[17px]' },
  lg: { num: 'text-[36px] leading-none tracking-[-0.03em]', aff: 'text-[15px]' },
  md: { num: 'text-[28px] leading-none tracking-[-0.02em]', aff: 'text-[13px]' },
}

/** Angka besar ketebalan ringan, tabular; awalan/satuan kecil abu. */
export function BigNumber({ value, prefix, unit, size = 'xl', testId }: {
  value: ReactNode; prefix?: string; unit?: string; size?: Size; testId?: string
}) {
  const s = SIZE[size]
  return (
    <p data-testid={testId} className="flex items-baseline gap-1 font-light text-ink tabular-nums">
      {prefix ? <span className={`${s.aff} font-normal text-neutral-500`}>{prefix}</span> : null}
      <span className={s.num}>{value}</span>
      {unit ? <span className={`${s.aff} font-normal text-neutral-500`}>{unit}</span> : null}
    </p>
  )
}
