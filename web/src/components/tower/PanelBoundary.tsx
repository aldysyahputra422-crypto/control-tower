'use client'

import { Component, type ReactNode } from 'react'

type Props = { title: string; className?: string; children: ReactNode }

/** Bila satu panel gagal dirender, panel lain tetap tampil; pesan jelas, bukan layar kosong. */
export class PanelBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section role="alert" className={`flex flex-col gap-2 rounded-card bg-card-soft p-5 ${this.props.className ?? ''}`}>
        <h2 className="flex items-center gap-2.5 text-[15px] font-medium text-ink">
          <span aria-hidden className="size-3 shrink-0 rounded-[3px] bg-lime" />
          {this.props.title}
        </h2>
        <p className="text-[14px] text-neutral-700">Panel ini gagal ditampilkan.</p>
        <p className="text-[13px] text-neutral-500">Muat ulang halaman. Angka di kartu lain tetap bisa dibaca.</p>
      </section>
    )
  }
}
