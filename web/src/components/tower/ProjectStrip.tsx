import Link from 'next/link'
import { GuideButton } from '@/components/guide/GuideButton'
import { LINKS, LIVE_URL, REPO_URL } from '@/lib/case-study-copy'

const link = 'font-medium text-ink underline decoration-ink/20 underline-offset-[3px] hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-sm'

/** Strip tipis di paling atas: konteks portofolio + tautan + tombol "Cara membaca". */
export function ProjectStrip() {
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1 px-1 py-2 text-[13px] text-ink-2">
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="size-2 rounded-full bg-ink" />
        Proyek portofolio
      </span>
      <span aria-hidden className="text-muted">·</span>
      <Link href="/studi-kasus" className={link}>Baca studi kasus (2 menit)</Link>
      <span aria-hidden className="text-muted">·</span>
      <Link href="/checkin" className={link}>Coba portal sopir</Link>
      <span aria-hidden className="text-muted">·</span>
      <a href={LIVE_URL} className={link}>{LINKS.live}</a>
      {REPO_URL && (
        <>
          <span aria-hidden className="text-muted">·</span>
          <a href={REPO_URL} className={link}>{LINKS.github}</a>
        </>
      )}
      <span className="ml-auto">
        <GuideButton />
      </span>
    </div>
  )
}
