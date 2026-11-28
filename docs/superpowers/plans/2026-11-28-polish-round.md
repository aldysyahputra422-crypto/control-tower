# Putaran poles tipis — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dasbor dan studi kasus lebih mudah dibaca orang awam dalam sekilas tanpa mengubah tata letak: pembatas dan kontras lebih tegas, grafik lebih terbaca, tur gelap menggantikan panel "Cara membaca", tombol "?" dipangkas, teks ditulis ulang dengan suara praktisi, studi kasus tidak teknis, video diganti simulasi chat WA.

**Architecture:** Poles di atas kode yang ada (Next.js 16 App Router, Tailwind v4 tokens di `web/src/app/globals.css`, kosakata tunggal `TERMS` di `web/src/lib/tower-view.ts`, copy studi kasus di `web/src/lib/case-study-copy.ts`). Tur memakai `driver.js` yang di-import dinamis. Tidak ada perubahan skema, logika bisnis, atau grid.

**Tech Stack:** Next.js 16, React, Tailwind v4, driver.js (MIT), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-polish-round-design.md` (induk: `docs/superpowers/specs/2026-11-27-control-tower-design.md` §10.5).

**Mulai dari:** HEAD setelah final fix wave (`.superpowers/sdd/2026-11-27-control-tower/final-fix-wave-report.md`). HEAD awal = `5ba131a`.

## Global Constraints

- Grid, urutan kartu, bentuk grafik, logika bisnis, dan warna merek (lime hanya aksen/seleksi) tidak berubah.
- §10.5 tetap: status tidak hanya lewat warna (kata/pola tetap ada), teks ≥ 12 px, kontras teks ≥ 4,5:1 terhadap latarnya.
- Lighthouse mobile live tidak boleh turun dari angka di laporan fix wave; tur tidak boleh masuk bundle awal (import dinamis).
- **Suara teks:** kepala gudang/logistik berpengalaman 20 tahun menulis untuk atasan. Kalimat pendek, kesimpulan dulu, angka konkret, kata kerja operasional (keluarkan, pindahkan, geser, periksa). Dilarang: kata promosi ("canggih", "mulus", "memberdayakan", "revolusioner"), em dash beruntun, pola "bukan X, melainkan Y", tiga-serangkai hiasan, penyebutan AI/penguji AI/model, istilah teknis perangkat lunak di halaman (OpenWA, Baileys, sandbox, Drizzle, Vitest, Playwright, API, Postgres, Netlify). Detail teknis hanya di README/GitHub. Jalankan skill `stop-slop:stop-slop` atas setiap teks baru sebelum commit.
- Bahasa portal sopir tetap sederhana; jangan ubah teks WA ke sopir kecuali yang disebut di Task 4.
- Commit diakhiri `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; push ke `origin feat/control-tower` = deploy produksi (disetujui pemilik), hanya setelah semua cek lokal lulus; tanpa force-push.
- Vitest dan Playwright tidak dijalankan bersamaan (DB uji sama). Setelah `npm install`, jalankan `CT_NOSYNC=1 sh scripts/nosync.sh` jika lingkungan penulis (lihat README).

## Review Focus

1. Pengunjung yang menutup tur di langkah tengah lalu memuat ulang: tur tidak muncul lagi; tombol "Cara membaca" tetap memutarnya dari langkah 1. (Task 2)
2. Tur di HP 390 px: popover tidak keluar layar, elemen yang disorot di-scroll ke tampilan, langkah untuk elemen yang tak ada (mis. data kosong) dilewati tanpa error. (Task 2)
3. Tautan "Coba jadi sopir…" saat kode demo Kejayan sudah terpakai di sesi ini: portal tetap terbuka tanpa error, form tidak terisi paksa. (Task 3)
4. Pembaca layar: `InfoPopover` yang dihapus tidak meninggalkan `aria-describedby` yatim; padanan awam tetap terbaca. (Task 3)
5. Mode gelap OS / zoom 200 %: garis bantu dan label angka grafik tidak bertabrakan atau terpotong. (Task 1)

---

### Task 1: Pembatas, kontras, dan grafik

**Files:**
- Modify: `web/src/app/globals.css` (token warna)
- Modify: `web/src/components/ui/Card.tsx`, `web/src/components/tower/KpiCard.tsx` (border kartu dan pemisah internal)
- Modify: `web/src/components/tower/LeadTimeBars.tsx`, `web/src/components/tower/SlowRoutesChart.tsx`
- Create: `web/tests/unit/contrast.test.ts`
- Modify: e2e yang memeriksa markup grafik (`web/tests/e2e/tower-panels.spec.ts`)

**Interfaces:**
- Produces: token `--color-hairline` ≈ `rgb(22 24 27 / 0.12)`, `--color-hairline-strong` ≈ `rgb(22 24 27 / 0.20)`, `--color-muted` ≈ `#5a6068`, `--color-ink-2` ≈ `#434950`; warna status sedikit lebih jenuh (nilai persis = keputusan pembangun, wajib lolos uji kontras).

- [ ] **Step 1: Uji kontras gagal dulu.** `contrast.test.ts` membaca `globals.css`, mem-parse token, dan menegaskan rasio WCAG ≥ 4,5 untuk pasangan: `muted`/`card`, `muted`/`page`, `muted`/`raised`, `ink-2`/`card`, `kritis-ink`/`kritis-band`, `waspada-ink`/`waspada-band`, `aman-ink`/`card`; serta ≥ 3,0 untuk `hairline-strong` sebagai garis non-teks terhadap `card` diabaikan (garis bukan teks — cukup uji visual). Tambah satu asersi bahwa `muted` lebih gelap dari nilai lama `#666c74` agar uji gagal sebelum perubahan.
- [ ] **Step 2: Run** `cd web && npx vitest run tests/unit/contrast.test.ts` → FAIL pada asersi "lebih gelap".
- [ ] **Step 3: Ubah token** di `globals.css`; kartu memakai `border-hairline-strong`, pemisah internal `border-hairline`.
- [ ] **Step 4: Grafik.** LeadTimeBars dan SlowRoutesChart: garis bantu vertikal tipis tiap 25 % (`stroke` = hairline), garis target 2 px warna `ink` dengan label "target N jam", nilai tiap batang ditulis langsung (di dalam batang bila muat, di ujung bila tidak), batang di atas 1,5× target memakai `kritis`. Tabel `sr-only` tetap.
- [ ] **Step 5: Run** `npx vitest run` → PASS; `npm run e2e` → PASS (perbarui selektor grafik bila perlu; catat setiap perubahan ekspektasi).
- [ ] **Step 6: Screenshot** `/` desktop 1440 dan mobile 390 ke `.superpowers/sdd/2026-11-28-polish/t1-*.png`; periksa sendiri tidak ada label bertabrakan (termasuk zoom 200 %).
- [ ] **Step 7: Commit** `style(web): firmer dividers, contrast and chart gridlines/value labels`.

### Task 2: Tur gelap menggantikan "Cara membaca"

**Files:**
- Create: `web/src/lib/tour-steps.ts`, `web/src/components/guide/GuidedTour.tsx`
- Modify: `web/src/components/guide/GuideButton.tsx`, `web/src/components/guide/guide-store.ts`, `web/src/app/page.tsx`
- Delete: `web/src/components/guide/ReadingGuide.tsx` (dan skrip pra-hidrasinya)
- Test: `web/tests/unit/tour-steps.test.ts`, `web/tests/e2e/tower-guide.spec.ts` (tulis ulang)

**Interfaces:**
- Produces: `export type TourStep = { target: string; title: string; body: string }` dan `export const TOUR_STEPS: readonly TourStep[]` (6 langkah, `target` = selektor `[data-tour="…"]`); `export const TOUR_SEEN_KEY = 'ct_tour_seen_v1'`; `startTour(): Promise<void>` diekspor dari `GuidedTour.tsx` (import dinamis `driver.js` di dalamnya).
- Langkah (judul ≤ 6 kata, isi ≤ 25 kata, suara Global Constraints): 1 ringkasan KPI atas · 2 rak FEFO (satu balok = satu kiriman; makin kiri makin dekat kedaluwarsa) · 3 "Tangani minggu ini" · 4 suhu zona · 5 truk hari ini + kuota 2/gudang · 6 saran tindakan (Rp yang bisa diselamatkan). Tambahkan atribut `data-tour` pada elemen tersebut.

- [ ] **Step 1: Uji unit gagal:** `TOUR_STEPS.length === 6`; setiap `title` ≤ 6 kata, `body` ≤ 25 kata; tidak ada yang cocok `/\bAI\b|penguji|sandbox/i`; semua `target` unik dan berbentuk `[data-tour="..."]`.
- [ ] **Step 2: Run** → FAIL (modul belum ada).
- [ ] **Step 3: Implementasi** `tour-steps.ts`; `npm i driver.js`; `GuidedTour` = komponen klien tanpa UI yang saat mount (sekali) memeriksa `localStorage[TOUR_SEEN_KEY]`, jika belum ada memanggil `startTour()` setelah `requestIdleCallback`/2 dtk; `startTour` memfilter langkah yang elemennya ada, overlay gelap (opacity ≈ 0,75), tombol "Lanjut"/"Kembali"/"Lewati", teks progres "2 dari 6", Esc menutup; menutup di langkah mana pun menulis `TOUR_SEEN_KEY`. Gaya popover memakai token proyek (CSS kecil di `globals.css`, bukan tema bawaan driver.js). `GuideButton` memanggil `startTour()`.
- [ ] **Step 4: Hapus** `ReadingGuide` dan render-nya di `page.tsx`; ganti dengan `<GuidedTour />` di luar Suspense.
- [ ] **Step 5: E2E** (tulis ulang `tower-guide.spec.ts`): kunjungan pertama → popover "1 dari 6" terlihat dan overlay ada; klik "Lanjut" → "2 dari 6"; Esc → tertutup; reload → tidak muncul; klik "Cara membaca" → "1 dari 6" lagi; di 390 px popover seluruhnya di dalam viewport. Pengujian lain yang tidak menguji tur men-set `TOUR_SEEN_KEY` lewat `addInitScript` agar tidak terganggu.
- [ ] **Step 6: Run** vitest lalu e2e → PASS; `npm run build` → cek chunk awal `/` tidak memuat driver.js (grep output `.next` atau bandingkan ukuran First Load JS dengan sebelum).
- [ ] **Step 7: Commit** `feat(web): dark guided tour replaces reading panel`.

### Task 3: Pangkas "?" dan tautan "Coba jadi sopir"

**Files:**
- Modify: `web/src/app/page.tsx`, `web/src/components/tower/{AdvisorList,FefoRack,TrucksToday,FefoInteractive,GateInLog}.tsx`, `web/src/components/checkin/CheckinForm.tsx`, `web/src/lib/tower-view.ts`
- Test: `web/tests/e2e/tower.spec.ts`, `web/tests/e2e/checkin.spec.ts`

**Interfaces:**
- Consumes: `TERMS` (tower-view.ts).
- Produces: query `?coba=<warehouseCode>` pada `/checkin` — setelah daftar kode demo termuat, `CheckinForm` memanggil `pickDemo` untuk kode dengan `warehouseCode` itu bila ada; bila tidak ada, diam.

- [ ] **Step 1: E2E gagal dulu:** di `/` jumlah tombol `TermInfo` = 4 (term `fefo`, `var`, `demurrage`, `gate`); di kartu demurrage ada tautan bernama "Coba jadi sopir di gudang yang penuh" dengan `href` `/checkin?coba=KJY`; membuka tautan itu → field Surat Jalan berisi kode demo KJY; kirim → layar DITOLAK; kembali ke `/` → kartu demurrage memuat "1 truk ditolak di demo Anda". Kasus kode KJY sudah terpakai → `/checkin?coba=KJY` terbuka tanpa error, field kosong.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementasi.** Hapus `<TermInfo>` selain 4 term di atas di dasbor (portal sopir tidak berubah); padanan awam di judul tetap. `TERMS` entri yang tak lagi dipakai di UI boleh tetap (dipakai uji) — jangan tinggalkan `aria-describedby` yang menunjuk id yang hilang. Kartu demurrage: saat demo dan `demurrageSession.trucks === 0` tampilkan tautan; saat > 0 tampilkan "{n} truk ditolak di demo Anda · {Rp}" (tetap "tidak dihitung di angka utama").
- [ ] **Step 4: Run** vitest lalu e2e → PASS.
- [ ] **Step 5: Commit** `feat(web): fewer info buttons; try-as-driver link on demurrage card`.

### Task 4: Tulis ulang teks + studi kasus non-teknis + simulasi chat WA

**Files:**
- Modify: `web/src/lib/tower-view.ts` (hint/plain/body `TERMS`, `ADVICE_KIND`, verdict), `web/src/app/page.tsx` (judul/konteks kartu), `web/src/components/tower/*` (string tetap di komponen)
- Modify: `web/src/lib/case-study-copy.ts`, `web/src/app/studi-kasus/page.tsx`
- Create: `web/src/components/case/WaChatMock.tsx`
- Modify: `README.md` (pindahkan detail teknis yang dihapus dari halaman: OpenWA/Baileys, sandbox, cara uji)
- Test: `web/tests/unit/copy-voice.test.ts`, `web/tests/e2e/case-study.spec.ts`

**Interfaces:**
- Hapus `VIDEO_READY`, `VIDEO` dan uji drift-nya; `WaChatMock({ variant: 'diterima' | 'ditolak' })` merender gambar percakapan WhatsApp statis (gelembung, jam, centang) memakai teks dari `web/src/lib/domain` yang sama dengan yang dikirim ke sopir (`waAccepted`/`waRejected` dengan data contoh tetap), jadi tidak bisa menyimpang dari pesan nyata. `aria-label` merangkum isi.

- [ ] **Step 1: Uji unit gagal:** `copy-voice.test.ts` mengumpulkan semua string ekspor `case-study-copy.ts` dan `TERMS`/`ADVICE_KIND` lalu menegaskan tidak cocok `/\bAI\b|penguji|OpenWA|Baileys|sandbox|Drizzle|Vitest|Playwright|Postgres|Netlify|canggih|mulus|revolusioner|memberdayakan/i` (kecuali `CREDITS`/`ATTRIBUTION` yang wajib menyebut lisensi dan nama proyek pihak ketiga — kecualikan eksplisit), dan tidak ada kalimat > 25 kata.
- [ ] **Step 2: Run** → FAIL (mis. "Keterbacaan diuji dua penguji AI").
- [ ] **Step 3: Tulis ulang** semua teks dasbor dan studi kasus sesuai suara di Global Constraints; studi kasus: masalah → apa yang dilakukan gudang dengan alat ini → dampak dalam Rp/jam → batas data yang jujur (simulasi, DataCo CC BY 4.0) → tautan GitHub untuk detail teknis. Kalimat WhatsApp: "Sopir langsung menerima kabar lewat WhatsApp: diterima dengan Gate Pass, atau ditolak dengan jadwal pengganti." Jalankan `stop-slop:stop-slop` atas hasil.
- [ ] **Step 4: Ganti** bagian video dengan dua `WaChatMock` berdampingan (bertumpuk di HP).
- [ ] **Step 5: E2E** `case-study.spec.ts`: teks halaman tidak memuat pola terlarang di atas (di luar blok kredit); dua simulasi chat terlihat dan memuat "GATE PASS"/"DITOLAK"; tidak ada elemen `video`.
- [ ] **Step 6: Run** vitest lalu e2e → PASS; tsc, lint, build → bersih.
- [ ] **Step 7: Commit** (dua commit: `copy(web): practitioner voice across dashboard and case study`, `feat(web): WhatsApp chat simulation replaces video section`).

### Task 5: Verifikasi live

- [ ] **Step 1:** `npm test`, `npm run e2e`, `npx tsc --noEmit`, `npm run lint`, `npm run build` → semua lulus.
- [ ] **Step 2:** Push `origin feat/control-tower`; tunggu situs menyajikan build baru (cek teks baru muncul, maks 15 menit, progres tiap 5 menit).
- [ ] **Step 3:** Lighthouse mobile (2 run, laporkan yang ke-2) dan desktop pada URL live; bandingkan dengan laporan fix wave. Jika mobile turun > 3 poin, cari penyebabnya dan perbaiki sebelum lapor.
- [ ] **Step 4:** Screenshot desktop + mobile (dasbor, tur langkah 2, studi kasus chat WA) ke `.superpowers/sdd/2026-11-28-polish/`.
- [ ] **Step 5:** Laporan `.superpowers/sdd/2026-11-28-polish/report.md`; catat apakah badge/HUD Netlify masih disisipkan (pengaturan pemilik).
