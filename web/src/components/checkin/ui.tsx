export function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={`size-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  )
}

export const btnPrimary =
  'inline-flex h-14 w-full items-center justify-center rounded-full bg-ink px-6 text-[16px] font-medium text-white transition-colors hover:bg-black active:bg-black disabled:cursor-not-allowed disabled:bg-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

export const btnSecondary =
  'inline-flex h-14 w-full items-center justify-center rounded-full bg-card px-6 text-[16px] font-medium text-ink ring-1 ring-black/10 ring-inset transition-colors hover:bg-card-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
