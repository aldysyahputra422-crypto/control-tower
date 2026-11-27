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
      <section role="alert" className={`flex flex-col gap-2 rounded-panel bg-card p-6 ${this.props.className ?? ''}`}>
        <h2 className="text-[16px] leading-6 font-medium text-ink">{this.props.title}</h2>
        <p className="text-[14px] text-ink-2">Panel ini gagal ditampilkan.</p>
        <p className="text-[13px] text-muted">Muat ulang halaman. Angka di kartu lain tetap bisa dibaca.</p>
      </section>
    )
  }
}
