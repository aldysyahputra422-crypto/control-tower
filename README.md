# Control Tower · Gudang Dingin Jawa Timur

**[Live demo](https://control-tower-gudang-dingin.netlify.app)** · **[GitHub](https://github.com/aldysyahputra422-crypto/control-tower)**

Proyek portofolio: pusat kendali untuk 4 gudang produk dingin milik **perusahaan fiktif** di Jawa Timur
(Kejayan, Sidoarjo, Mojokerto, Surabaya) dengan 2 pabrik (Pandaan, Gresik).

**Masalahnya.** Susu, yoghurt, keju dan frozen food punya umur simpan pendek. Kalau gudang tidak tahu batch mana
yang harus keluar lebih dulu (FEFO), stok kedaluwarsa dan dibuang. Gudang hanya sanggup membongkar 2 truk per hari,
jadi truk ketiga yang datang tanpa jadwal menginap dan perusahaan membayar biaya menunggu (demurrage). Rute pabrik
yang rutin terlambat dan stok sistem yang tidak cocok dengan rak menambah biaya yang tidak terlihat. Dasbor ini
menunjukkan nilai stok yang terancam dalam Rupiah, rute yang terlambat, kuota truk per hari, dan saran tindakan yang
bisa dijelaskan langkah hitungnya. Portal sopir menegakkan kuota 2 truk/gudang/hari di database.

Ringkasan 2 menit untuk pembaca non-teknis: halaman **`/studi-kasus`** di aplikasi.

| Dasbor (`/`, 1440 px) | Portal sopir (`/checkin`, HP) |
|---|---|
| ![Dasbor Control Tower](docs/screenshots/dasbor.png) | ![Portal sopir](docs/screenshots/portal-sopir.png) |

## Arsitektur

```
DataCo (asli) ──► pipeline Python (uv) ──► seed CSV ──► Postgres
  + simulasi: SKU, batch, suhu, cycle count,              ▲
    retur, booking, penolakan (seed acak 42)              │
                                                          │
Next.js (App Router) ── /  /checkin  /studi-kasus ────────┤
                     ── API: booking, kuota, foto ────────┘
                     ── WhatsApp: OpenWA lokal; pratinjau bila salah satu OPENWA_URL / OPENWA_API_KEY / OPENWA_SESSION_ID kosong
```

- `pipeline/`: bersihkan CSV DataCo (diletakkan manual) → simulasi → ekspor seed (`out/seed/*.csv`, skema di `out/seed/SCHEMA.md`).
  Notebook `pipeline/notebooks/analysis.ipynb` menjelaskan pembersihan DataCo dan setiap asumsi simulasi.
- `web/`: Next.js + Tailwind + Drizzle. Kuota dikunci dengan advisory lock Postgres + batasan unik
  (gudang, tanggal, slot); Advisor berbasis aturan (`web/src/lib/domain/advisor.ts`), tanpa ML.
- Demo online: tiap pengunjung punya sandbox (cookie), WhatsApp tampil sebagai pratinjau.

## Detail teknis di balik studi kasus

Halaman `/studi-kasus` ditulis untuk orang operasional. Detail teknisnya ada di sini.

- **Kuota 2 truk/gudang/hari dijaga di database.** Advisory lock Postgres per (gudang, tanggal) ditambah batasan unik
  (gudang, tanggal, slot). Uji DB menjalankan dua pendaftaran serentak untuk slot terakhir sebanyak 20 kali: selalu
  tepat satu yang lolos (`web/tests/db/`).
- **Kode booking = nomor surat jalan**, berlaku rencana −1 s.d. +3 hari, jadi sopir yang ditolak bisa pindah tanggal
  dengan surat jalan yang sama.
- **Advisor berbasis aturan** (`web/src/lib/domain/advisor.ts`): tiap saran membawa alasan dalam angka dan nilai Rupiah;
  mutasi stok mengisi kekurangan gudang tujuan dari batch yang paling dulu kedaluwarsa, tanpa saran ganda.
- **Foto sopir** diubah jadi PNG 3 nada di browser sebelum diunggah (`web/src/lib/photo/stylize.ts`).
- **Demo online**: tiap pengunjung mendapat sandbox sendiri lewat cookie (`web/src/lib/session.ts`), batas 20 percobaan
  booking per sesi, dan WhatsApp hanya dipratinjau.
- **WhatsApp sungguhan** berjalan lokal lewat [OpenWA](https://github.com/rmyndharis/OpenWA) dengan engine Baileys
  (klien WhatsApp tidak resmi; pakai nomor cadangan). Teks pesan ada di `web/src/lib/domain/templates.ts`; contoh chat
  di studi kasus dirangkai oleh fungsi yang sama (`web/src/components/case/WaChatMock.tsx`).
- **Pengujian**: `npm test` (Vitest: unit + DB), `npm run e2e` (Playwright), `npx tsc --noEmit`, `npm run lint`.
  Uji `web/tests/unit/copy-voice.test.ts` menjaga teks studi kasus dan dasbor bebas istilah teknis dan kalimat
  di atas 25 kata.

## Menjalankan lokal

Kebutuhan: Node 24, [uv](https://docs.astral.sh/uv/) (hanya untuk pipeline), PostgreSQL 16 atau 17.

**1. Postgres.** Pakai instalasi Postgres 16/17 apa pun (paket OS, Homebrew, Postgres.app, atau container), lalu
buat dua database:

```sh
createdb control_tower && createdb control_tower_test
```

**2. Pipeline (opsional, seed sudah di-commit).** Taruh `DataCoSupplyChainDataset.csv` di `pipeline/data/raw/`
(tidak di-commit; tanpa file ini pipeline memakai distribusi cadangan), lalu:

```sh
cd pipeline
uv sync
uv run pipeline build --anchor 2026-11-27 --out out/seed
uv run pytest
uv run jupyter nbconvert --execute --to notebook --inplace notebooks/analysis.ipynb
```

`--inplace` menimpa notebook yang di-commit (beserta output-nya); periksa `git diff` sebelum commit.

**3. Web.**

```sh
cd web
npm install
cp .env.example .env.local        # isi DATABASE_URL dan DATABASE_URL_TEST
npm run db:migrate && ALLOW_SEED_RESET=1 npm run db:seed   # tanggal seed digeser ke hari ini (WIB)
npm test                          # unit + DB
npm run e2e                       # Playwright; jangan bersamaan dengan npm test (DB uji sama)
npm run dev                       # http://localhost:3000
```

`db:seed` menghapus semua data, jadi menolak jalan kecuali `DEMO_MODE=true`, `ALLOW_SEED_RESET=1`, atau nama database berakhiran `_test`.

`DEMO_MODE=true` menyalakan sandbox per pengunjung dan batas 20 percobaan booking per sesi.

**4. WhatsApp sungguhan (opsional): OpenWA dari source, tanpa Docker.**

```sh
git clone https://github.com/rmyndharis/OpenWA && cd OpenWA
nvm use 22 && npm ci
ENGINE_TYPE=baileys npm run dev   # wajib baileys; API di http://localhost:2785/api, API key di data/.api-key
```

Buat satu sesi, scan QR dari `GET /api/sessions/{id}/qr`, lalu isi `OPENWA_URL`, `OPENWA_API_KEY`,
`OPENWA_SESSION_ID` (dan `PUBLIC_PORTAL_URL`) di `web/.env.local`. Bila salah satu dari tiga variabel OPENWA itu kosong, pesan hanya dipratinjau.
Baileys adalah klien WhatsApp tidak resmi: pakai nomor cadangan.

### Catatan lingkungan penulis

Penulis memakai macOS 14 dengan Postgres.app 17 (Homebrew `postgresql@16` gagal build di sana):
`B=/Applications/Postgres.app/Contents/Versions/17/bin`, `D="$HOME/Library/Application Support/Postgres/var-17"`,
sekali `$B/initdb -D "$D" -U $(whoami) --auth=trust -E UTF8 --locale=en_US.UTF-8`, lalu
`$B/pg_ctl -D "$D" -l "$D/server.log" -o "-p 5432" -w start` (hentikan dengan `$B/pg_ctl -D "$D" stop`).
Bila repo berada di folder iCloud, `CT_NOSYNC=1 npm install` menjadikan `web/node_modules` dan `web/.next`
symlink ke `*.nosync` (di-gitignore) lewat `web/scripts/nosync.sh`; tanpa `CT_NOSYNC=1` skrip itu tidak melakukan apa-apa.
Untuk venv: `cd pipeline && uv sync && mv .venv .venv.nosync && ln -s .venv.nosync .venv`.

## Deploy (Netlify)

`netlify.toml` di root repo memakai `base = "web"` dan `npm run build`. Variabel lingkungan produksi
(tanpa rahasia di repo; isi lewat dashboard Netlify):

| Variabel | Nilai |
|---|---|
| `DATABASE_URL` | **jangan diset** di Netlify: tanpa variabel ini aplikasi memakai Netlify Database (`@netlify/database`, `NETLIFY_DB_URL` otomatis) |
| `DEMO_MODE` | `true` (sandbox per pengunjung; juga izin untuk reset/seed) |
| `PHOTO_STORE` | `blobs` (foto di Netlify Blobs) |
| `PUBLIC_PORTAL_URL` | URL publik situs |
| `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID` | dikosongkan online (pesan WhatsApp hanya dipratinjau) |
| `WA_LIVE_ALLOWED` | jangan diset. Dengan `DEMO_MODE=true`, WhatsApp selalu pratinjau kecuali `WA_LIVE_ALLOWED=1` |

Scheduled function `web/netlify/functions/daily-reset.mts` (`0 17 * * *` UTC = 00.00 WIB) memanggil
`dailyReset(todayWIB())`: memuat ulang seed bergeser ke hari ini dan menghapus semua foto unggahan.
CSV seed disalin ke `web/seed/` oleh skrip `prebuild` lalu dibundel lewat `functions.included_files = ["seed/*.csv"]`
(path di luar base seperti `../pipeline/...` tidak dijamin ikut dibundel); untuk server Next.js lewat
`outputFileTracingIncludes`.

Database: Netlify Database (Postgres terkelola, di-provision karena paket `@netlify/database` ada). Skema
diterapkan Netlify saat deploy dari `web/netlify/database/migrations/` (salinan migrasi Drizzle dengan
nama `<timestamp>_<slug>.sql`; `npm run db:generate` menyalinnya otomatis lewat
`scripts/sync-netlify-migrations.mjs`, jangan pernah mengubah file yang sudah diterapkan). Lokal tetap
`DATABASE_URL` + `npm run db:migrate`. Database hosted mulai kosong: permintaan pertama (bila
`DEMO_MODE=true` dan tabel `warehouses` kosong) menjalankan `dailyReset(todayWIB())` sekali, dengan kunci
advisory agar aman paralel (`src/lib/demo/ensure-seeded.ts`). Cara yang sama menjadi cadangan bila reset
terjadwal terlewat: bila tanggal seed (tanggal terakhir `demand_daily`) bukan hari ini (WIB), seed dimuat ulang
sekali.

## Asal data dan atribusi

| Data | Sumber |
|---|---|
| Distribusi keterlambatan kirim (rasio aktual/jadwal, p10/p50/p90 ≈ 0,6/1,25/2,0) | **Asli**, DataCo |
| Pola pesanan per hari (hasilnya hampir datar, ±1%) | **Asli**, DataCo |
| SKU, harga, batch, kedaluwarsa, suhu, cycle count, rusak/retur, booking, penolakan | Simulasi, asumsi di `pipeline/src/pipeline/simulate.py` |

Tiap rute mengambil pita kuantil tetap dari distribusi DataCo; dua rute sengaja lambat (Gresik → Kejayan, koridor
terpanjang; Pandaan → Surabaya, tol Porong–Waru yang padat).

> Constante, F., Silva, F., & Pereira, A. (2019). *DataCo SMART SUPPLY CHAIN FOR BIG DATA ANALYSIS* (V5).
> Mendeley Data. DOI [10.17632/8gx2fvg2k6.5](https://doi.org/10.17632/8gx2fvg2k6.5) · https://data.mendeley.com/datasets/8gx2fvg2k6/5 ·
> Lisensi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
> Diunduh lewat mirror Kaggle. Diolah: hanya kolom pengiriman dan pesanan, baris jadwal 0 hari dibuang,
> rasio dibatasi 0,6–2,5, lalu diskalakan ke rute Jawa Timur.

Nama perusahaan, pabrik, gudang, produk dan sopir fiktif. Tidak ada nama atau logo merek nyata.

## Kredit

- Data: DataCo Smart Supply Chain, Constante, Silva & Pereira, CC BY 4.0 (di atas).
- Arah visual: metode **unslop** oleh Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0.
- WhatsApp lokal: [OpenWA](https://github.com/rmyndharis/OpenWA), MIT.
- Font Geist, ikon Lucide.

## Keterbatasan

- Hampir semua data simulasi; angka Rupiah menunjukkan cara kerja alat, bukan hasil gudang nyata.
- Bukan sistem produksi: tanpa login per peran, tanpa integrasi ERP.
- WhatsApp di versi online hanya pratinjau; pengiriman sungguhan butuh OpenWA lokal.
- Foto sopir diubah jadi gambar 3 nada di browser sebelum diunggah. Ini mengurangi detail wajah, bukan anonimisasi
  sempurna, dan hanya dijamin di klien (API masih menerima JPEG dari klien lain).
- Ambang akurasi stok 98%, batas rusak/retur 2%, dan biaya menginap Rp 750.000/truk/malam adalah asumsi proyek.
