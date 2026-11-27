import Link from 'next/link'

const link = 'font-medium text-ink underline decoration-black/20 underline-offset-[3px] hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-sm'

/** Strip tipis di paling atas: konteks portofolio + dua tautan. */
export function ProjectStrip() {
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1 px-1 py-2 text-[13px] text-neutral-600">
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="size-2 rounded-full bg-ink" />
        Proyek portofolio
      </span>
      <span aria-hidden className="text-neutral-400">·</span>
      <Link href="/studi-kasus" className={link}>Baca studi kasus (2 menit)</Link>
      <span aria-hidden className="text-neutral-400">·</span>
      <Link href="/checkin" className={link}>Coba portal sopir</Link>
    </div>
  )
}
