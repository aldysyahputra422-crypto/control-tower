# Desain: Multi-Warehouse & Cold-Chain Control Tower

Tanggal: 27 November 2026 · Status: draf, menunggu persetujuan pemilik proyek

## 1. Maksud dan alasan

Proyek portofolio untuk melamar magang Supply Chain / Data Analyst di perusahaan FMCG dan logistik besar di Indonesia (contoh target: Nestlé, Unilever, Danone, Indofood, Pelindo). Aplikasi ini mensimulasikan *control tower* untuk 4 gudang distribusi produk dingin (susu, yoghurt, es krim, frozen food) milik **perusahaan fiktif** di Jawa Timur: **Kejayan (Pasuruan), Sidoarjo, Mojokerto, Surabaya**.

Yang ingin dibuktikan pemiliknya kepada HR/user: ia **analis supply chain yang bisa membangun alat kerja nyata**, bukan sekadar membuat grafik. Bukti dari riset X (±50 post asli, lihat `research/`) konsisten:
- Recruiter mencari kemampuan memecahkan masalah bisnis nyata, bukan daftar tools.
- Dampak harus berupa angka (Rp, %, jam). Chart tanpa konteks bisnis dianggap usang.
- Dataset Kaggle yang sudah dianalisis ratusan kali bernilai minus. Studi kasus spesifik lebih menonjol.
- Kombinasi SCM + data adalah daya jual.
- Masalah lapangan yang diakui praktisi: SKU menumpuk sampai kedaluwarsa, selisih stok opname, antrean truk dan biaya menunggu, biaya logistik Indonesia yang tinggi.

**Ukuran sukses:** seorang HR yang membuka link untuk pertama kali paham dalam 60 detik masalah apa yang dipecahkan, berapa nilainya dalam Rp, dan bisa langsung mencoba portal sopir. (Diuji ke minimal 3 orang yang belum pernah melihat proyek ini.)

## 2. Tujuan, bukan tujuan, anti-tujuan

**Tujuan**
- Dasbor Control Tower setara produk profesional, mengacu pada referensi desain (bento grid, abu muda, aksen lime, angka besar).
- Portal check-in sopir yang benar-benar menegakkan **maksimal 2 truk per gudang per tanggal**, di server.
- Notifikasi WhatsApp sungguhan lewat OpenWA (lokal), dan pratinjau WA di versi online.
- Advisor yang setiap rekomendasinya punya angka Rp dan bisa dijelaskan langkah hitungnya.
- Halaman Studi Kasus: masalah → pendekatan → dampak, plus video demo WA 60 detik.
- Asal-usul data transparan (mana data asli, mana simulasi).

**Bukan tujuan**
- Bukan sistem produksi (tanpa login multi-peran, tanpa integrasi ERP/SAP).
- Tanpa model machine learning. Advisor berbasis aturan dan perhitungan.
- Tidak mendukung lebih dari 4 gudang.

**Anti-tujuan (gagal walau secara teknis berjalan)**
- Terlihat seperti dasbor template: kartu generik, emoji, gradien hiasan, ikon bawaan tanpa disesuaikan, teks "Lorem/Welcome".
- Paragraf "AI insight" yang mengambang tanpa angka.
- Mengaku data simulasi sebagai data asli perusahaan, atau memakai nama/logo merek nyata.
- Link demo yang lambat, kosong, atau error saat HR membukanya.

## 3. Batasan

- Laptop pengembang: MacBook Air RAM 8 GB. OpenWA wajib `ENGINE_TYPE=baileys`.
- Hosting: **Netlify** (paket gratis). Netlify tidak menjalankan backend Python.
- Database: Postgres gratis (Neon, terintegrasi Netlify). Foto: Netlify Blobs.
- WhatsApp: OpenWA (`rmyndharis/OpenWA`, MIT, NestJS, Docker) hanya berjalan lokal. Nomor WA cadangan sudah tersedia (Baileys = klien tidak resmi, ada risiko blokir).
- Data mentah: **DataCo Smart Supply Chain for Big Data Analysis** (Constante dkk.), Mendeley Data `data.mendeley.com/datasets/8gx2fvg2k6/5`, lisensi **CC BY 4.0** (terverifikasi 27 Nov 2026). File diunduh dari mirror Kaggle lewat akun Kaggle pemilik proyek (memenuhi brief "data dari Kaggle"); atribusi tetap ke sumber asli di Mendeley Data, dicantumkan di Studi Kasus dan README. Dataset cold-chain lain di Kaggle sudah diperiksa (27 Nov 2026) dan ditolak: lisensi tidak jelas atau sintetis.
- Bahasa: portal sopir memakai bahasa sehari-hari yang pendek dan jelas. Dasbor berbahasa Indonesia, tetapi istilah industri (FEFO, Lead Time, Value at Risk) dipertahankan dan diberi keterangan singkat.
- Data pribadi (no. WA, foto plat nomor) diperlakukan sesuai semangat UU PDP 27/2022 (lihat §9).

## 4. Pendekatan yang dipertimbangkan

| Pendekatan | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **A. Next.js full-stack di Netlify + pipeline data Python** | Satu link, cepat dibuka, tampilan bebas, kuota dijaga di server | Backend TypeScript, bukan Python | **Dipilih** |
| B. Next.js di Netlify + FastAPI di Render gratis | Backend Python | Server gratis tertidur, link butuh ±50 detik loading pertama. Fatal untuk kesan pertama | Ditolak |
| C. Streamlit `app.py` tunggal | Tercepat dibuat | Tetap terlihat seperti Streamlit, kuota hilang saat restart | Ditolak |

Alasan memilih A: kesan pertama HR adalah prioritas tertinggi. Sisi Python tetap ditampilkan lewat pipeline data dan notebook analisis di GitHub.

## 5. Arsitektur

```
DataCo (asli) ──► pipeline Python (uv) ──► seed SQL/CSV ──► Postgres (Neon)
  + simulasi: katalog SKU, batch, umur simpan,               ▲
    suhu, cycle count, retur (seed acak tetap)               │
                                                             │
Next.js (Netlify) ─ halaman: /  /checkin  /studi-kasus       │
                  ─ API route: booking, kuota, advisor, KPI ─┘
                  ─ foto ──► Netlify Blobs
                  ─ WA ──► OpenWA (jika OPENWA_URL ada) atau mode pratinjau
```

- **Pipeline Python** (`pipeline/`, dikelola `uv`): unduh → bersihkan → petakan → simulasi → ekspor seed. Deterministik (seed acak tetap). Disertai notebook `analysis.ipynb` yang menjelaskan pembersihan dan asumsi, untuk dipajang di GitHub.
- **Next.js (App Router) + Tailwind**: tampilan dan API dalam satu proyek.
- **Mode WA**: jika variabel `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID` terisi, pesan dikirim sungguhan; jika tidak, aplikasi menampilkan pratinjau gelembung WA dan mencatat status "pratinjau".

## 6. Data

### 6.1 Asal data (ditampilkan apa adanya di Studi Kasus)

| Data | Sumber | Catatan |
|---|---|---|
| Pola lead time & risiko terlambat | **Asli** (DataCo: `Days for shipping (real)`, `Days for shipment (scheduled)`, `Late_delivery_risk`, `Shipping Mode`) | Distribusi keterlambatan diambil dari data asli, lalu diskalakan ke durasi dasar tiap rute Jatim berdasarkan jarak jalan |
| Pola volume pesanan harian | **Asli** (DataCo: tanggal & kuantitas pesanan) | Dipakai sebagai bentuk musiman permintaan |
| Katalog SKU dingin, harga Rp | Simulasi | ±20 SKU (susu UHT, susu pasteurisasi, yoghurt, keju, es krim, frozen food) dengan harga realistis |
| Batch, tanggal kedaluwarsa, stok per gudang | Simulasi | Dibuat agar matriks FEFO menampilkan sebaran hijau/kuning/merah/hitam yang masuk akal |
| Suhu per 10 menit per zona (chilled & frozen) per gudang | Simulasi | Termasuk beberapa kejadian penyimpangan suhu |
| Pengiriman pabrik → gudang (nomor Surat Jalan, tanggal rencana, lead time aktual) | Simulasi, pola keterlambatan dari DataCo | Sumber KPI Lead Time dan sumber validasi Kode Booking |
| Riwayat penolakan truk 30 hari | Simulasi | Sumber angka utama penghematan demurrage di Studi Kasus |
| Cycle count (stok sistem vs fisik), rusak/retur | Simulasi | Untuk KPI akurasi stok dan rusak/retur |
| Jadwal truk awal | Simulasi | Beberapa tanggal sengaja sudah penuh 2/2 agar penolakan bisa didemokan |

Periode data: 30 hari terakhir, dihitung relatif terhadap tanggal hari ini saat aplikasi berjalan (tanggal di seed digeser), sehingga demo selalu terlihat "terkini".

### 6.2 Jaringan
- **Pabrik (fiktif):** 2 pabrik, mis. "Pabrik Pandaan" dan "Pabrik Gresik". Rute = pabrik → gudang (8 rute) + antar-gudang (untuk mutasi).
- Jarak jalan antar titik diambil dari estimasi peta dan ditulis sebagai tabel konstanta.
- Nama perusahaan fiktif, **tanpa** nama atau logo merek nyata.

## 7. Aturan bisnis

### 7.1 Matriks FEFO (sisa umur simpan = tanggal kedaluwarsa − hari ini)
| Status | Kriteria | Arti |
|---|---|---|
| Hijau | > 90 hari | Aman |
| Kuning | 31–90 hari | Waspada, prioritaskan keluar dulu (FEFO) |
| Merah | 1–30 hari | Kritis, butuh clearance atau mutasi |
| Hitam | ≤ 0 hari, atau ditandai rusak | Expired / karantina, diblokir dari pengiriman |

- **Value at Risk (Rp)** = Σ (qty × harga pokok) untuk batch **Merah + Hitam**.
- **Nilai Waspada (Rp)** = sama, untuk batch **Kuning**, ditampilkan terpisah.
- Matriks ditampilkan per gudang × batch (kotak berwarna), dengan legenda warna dan indikator suhu gudang.

### 7.2 Cold-chain
- Setiap gudang punya **2 zona**: chilled (2–8 °C: susu, yoghurt, keju) dan frozen (≤ −18 °C: es krim, frozen food). Setiap SKU terikat ke satu zona, sehingga setiap batch ikut zonanya.
- Pembacaan suhu tiap 10 menit per zona.
- Status zona: **Normal**, atau **Menyimpang** jika ada ≥ 4 pembacaan berturut-turut (> 30 menit) di luar rentang dalam 24 jam terakhir. Status gudang = status zona terburuk. Matriks FEFO menampilkan suhu terkini per zona.

### 7.3 KPI
- **Lead Time pabrik → gudang (jam):** rata-rata durasi aktual per rute, dibandingkan target.
- **Akurasi Stok (%)** = 1 − Σ|stok sistem − stok fisik| / Σ stok sistem, dari cycle count.
- **Rusak/Retur (%)** = qty rusak + retur / qty diterima.
- **Value at Risk (Rp)**, lihat §7.1.
- **Estimasi penghematan demurrage (Rp)** = jumlah truk unik (plat × tanggal) yang ditolak sistem × biaya truk menginap per malam. Logikanya: tanpa aturan kuota, truk ke-3 dan seterusnya akan datang lalu menunggu bongkar sampai esok hari. Asumsi biaya disimpan sebagai konstanta (awal: Rp 750.000/truk/malam) dan ditampilkan di bawah angka.
  - **Angka utama** (dasbor dan Studi Kasus) dihitung dari **riwayat penolakan 30 hari di seed**, sehingga stabil dan bisa dipertanggungjawabkan.
  - Penolakan dari pengunjung demo ditampilkan terpisah sebagai "di sesi demo Anda" dan tidak mengubah angka utama.
- **5 Rute Paling Lambat:** grafik batang horizontal, diurutkan menurut rata-rata keterlambatan terhadap target.

### 7.4 Kuota truk (inti portal sopir)
- Maksimal **2 truk per gudang per tanggal**. Slot 1: 08.00–11.00, slot 2: 13.00–16.00.
- Ditegakkan di **database**: tabel booking memiliki batasan unik (gudang, tanggal, slot) dan slot hanya boleh 1 atau 2. Pendaftaran mengambil slot kosong pertama dalam satu transaksi, sehingga dua pendaftaran serentak untuk slot terakhir tidak bisa sama-sama lolos.
- Tanggal yang sudah lewat tidak bisa dipilih. Batas maju 14 hari.
- **Kode Booking = nomor Surat Jalan (SJ) dari pabrik**, mis. `SJ-PDN-24117`. Kode divalidasi terhadap tabel pengiriman: harus ada, tujuannya gudang yang dipilih, tanggal yang dipilih berada di jendela **rencana −1 s.d. rencana +3 hari** (toleransi penjadwalan ulang karena kuota penuh), dan belum dipakai booking lain. Alternatif "utama" yang ditawarkan saat penolakan dibatasi ke jendela ini, sehingga sopir bisa langsung mendaftar ulang dengan surat jalan yang sama. Alternatif "cadangan" (gudang lain) butuh surat jalan baru dari admin logistik; saat dipilih, kolom kode booking dikosongkan dengan penjelasan. Jika gagal: tolak dengan alasan yang jelas ("Kode booking tidak ditemukan" / "Kode ini untuk Gudang Mojokerto"), **tanpa** WA. Di mode demo, portal menampilkan 3 contoh kode yang valid agar pengunjung bisa mencoba.
- **Status booking:** Terjadwal → Tiba (gate-in) → Selesai bongkar, atau Tidak datang. Status diubah manajer dari Log Gate-In (tombol "Tandai tiba", "Selesai", "Tidak datang"); tidak ada halaman khusus satpam. Seed berisi campuran status.
- **Diterima:** terbitkan **Kode Gate Pass** (format `GP-<kode gudang>-<DDMMYY>-<slot>`, mis. `GP-SDA-021226-1`), simpan data dan foto, kirim WA konfirmasi.
- **Ditolak (2/2):** pendaftaran tidak disimpan sebagai booking (dicatat sebagai *penolakan* untuk KPI demurrage). Sistem mencari alternatif:
  1. **utama:** gudang yang sama, 3 hari berikutnya yang masih punya slot;
  2. **cadangan:** gudang lain di tanggal yang sama, diurutkan dari yang terdekat, diberi label "perlu konfirmasi admin logistik (re-route)", karena muatan biasanya sudah dialokasikan untuk gudang tertentu.
  Tampilkan maksimal 3 alternatif (minimal 2 dari opsi utama bila ada), kirim WA penolakan berisi alternatif tersebut dan larangan menginap.

### 7.5 Advisor
Berbasis aturan, setiap kartu berisi: **aksi**, **alasan dalam angka**, **dampak Rp**. Diurutkan menurut dampak Rp terbesar, maksimal 5 ditampilkan.
- **Mutasi stok:** jika gudang X punya batch Kuning/Merah untuk SKU s yang tidak akan habis terjual sebelum kedaluwarsa (berdasarkan rata-rata permintaan harian X), dan gudang Y punya stok s yang cukup untuk kurang dari 7 hari permintaan → sarankan memindahkan min(surplus X, kekurangan Y) karton dari X ke Y. Dampak = nilai yang terselamatkan − biaya angkut (Rp/karton/km, konstanta).
- **Rute terlambat:** rute dengan keterlambatan rata-rata > 20% di atas target.
- **Penyimpangan suhu:** gudang berstatus Menyimpang → cek reefer/cold room, sebut batch yang terdampak.
- **Kuota mendekati penuh:** gudang dengan ≥ 80% slot terisi dalam 7 hari ke depan → sarankan menggeser jadwal kirim pabrik ke hari yang masih longgar (sebut harinya), bukan mengalihkan muatan ke gudang lain.
- **Akurasi stok rendah:** gudang dengan akurasi < 98% → jadwalkan cycle count ulang.

Contoh keluaran: *"Pindahkan 120 karton Yoghurt Stroberi 200 ml (batch B-0412) dari Kejayan ke Surabaya (± 62 km). Sisa umur 18 hari; di Kejayan baru habis dalam 41 hari. Value at Risk turun Rp 18,4 jt."*

## 8. Integrasi WhatsApp (OpenWA)

- OpenWA dijalankan lokal **dari source tanpa Docker** (Docker tidak terpasang dan lebih berat untuk RAM 8 GB): Node 22 via nvm, `npm ci`, `npm run dev`, API di `http://localhost:2785/api`, API key di `data/.api-key`. Engine bawaan OpenWA adalah whatsapp-web.js, jadi **`ENGINE_TYPE=baileys` wajib diset**. Satu sesi untuk nomor cadangan; login dengan scan QR (`GET /api/sessions/{sessionId}/qr`). API key admin dibuat otomatis saat boot pertama. Postgres lokal untuk pengembangan dan uji: `postgresql@16` via Homebrew (bukan Docker).
- Endpoint: `POST /api/sessions/{sessionId}/messages/send-text`, header `X-API-Key` dan `Content-Type: application/json`, body `{"chatId": "628xxxxxxxxx@c.us", "text": "..."}` (terverifikasi dari README OpenWA, 27 Nov 2026).
- Nomor sopir dinormalisasi: `08xx` → `628xx`, lalu ditambah akhiran `@c.us`.
- WA gagal terkirim **tidak membatalkan** booking. Status kirim disimpan (terkirim / gagal / pratinjau) dan bisa dikirim ulang dari log Gate-In.

**Template diterima**
```
Halo Pak {nama}, pendaftaran truk {plat} DITERIMA.
Gudang: {gudang}
Tanggal: {hari}, {tanggal}
Jam bongkar: {jam slot}
Kode Gate Pass: {kode}
Tunjukkan kode ini ke satpam saat masuk. Datang tepat waktu ya, Pak.
```

**Template ditolak**
```
Halo Pak {nama}, mohon maaf, kuota truk di {gudang} tanggal {tanggal} sudah PENUH (2/2).
Truk tidak boleh menginap atau menunggu di area gudang.
Slot yang masih kosong:
1. {alternatif 1}
2. {alternatif 2}
Silakan daftar ulang di {link portal}. Terima kasih, Pak.
```

## 9. Data pribadi dan demo publik

- Versi online adalah demo publik. Data sopir di seed fiktif.
- **Setiap pengunjung punya sandbox sendiri.** Booking pengunjung disimpan dengan ID sesi (cookie) dan hanya terlihat oleh pengunjung itu, di atas data seed yang sama untuk semua orang. Akibatnya tidak ada pengunjung (atau bot) yang bisa memenuhi semua slot untuk HR berikutnya. Seed dirancang agar setiap pengunjung baru bisa mengalami **diterima** dan **ditolak** (mis. Kejayan hari ini sudah 2/2, Sidoarjo hari ini sisa 1 slot). Batas 20 percobaan booking per sesi per hari.
- Di mode lokal (OpenWA aktif), semua booking berada di satu data bersama, seperti sistem sungguhan.
- Nomor WA disamarkan di semua tampilan (`0812****6789`).
- Foto: hanya gambar (JPEG/PNG/HEIC), maks. 5 MB, dikompresi di browser sebelum diunggah.
- **Foto diubah menjadi visual bergaya vektor di HP sopir sebelum diunggah** (keputusan pemilik, 27 Nov 2026): foto plat bisa ikut menangkap wajah sopir, jadi foto asli tidak pernah dikirim ke server. Browser mengubahnya menjadi gambar dua-tiga warna (posterisasi bertinta gelap + aksen, gaya ilustrasi vektor) yang tetap membuat plat nomor terbaca, sementara detail wajah sangat dikurangi (resolusi rendah + 3 nada). Ini mengurangi risiko, bukan anonimisasi sempurna — keterbatasan ini disebut terbuka di Studi Kasus. Hanya versi bergaya itu yang disimpan dan ditampilkan. Baris data contoh memakai ilustrasi vektor truk dengan plat nomornya.
- Versi online **di-reset otomatis setiap hari** ke data seed (menghapus booking dan foto unggahan pengunjung).
- Teks kecil di portal: data dipakai hanya untuk demo dan dihapus harian.

## 10. Halaman dan pengalaman pengguna

### 10.1 Peta halaman
- `/` **Control Tower** (pintu masuk). Di atasnya ada strip tipis: "Proyek portofolio · Baca studi kasus (2 menit) · Coba portal sopir".
- `/checkin` **Portal Sopir**, dirancang untuk HP.
- `/studi-kasus` masalah, pendekatan, dampak Rp, asal data, video demo WA, link GitHub.

### 10.2 Control Tower (desktop-first, tetap rapi di tablet)
```
┌rail┐ Control Tower            [Semua gudang ▾] [30 hari ▾] [Mingguan →]
│    │ ┌ Value at Risk ──┐┌ Lead Time & 5 Rute Terlambat ─┐┌ Truk Hari Ini ─┐
│    │ │ Rp 412,8 jt     ││ batang hitam, sorotan lime     ││ Kejayan   2/2  │
│    │ │ Akurasi · Retur ││                                ││ Sidoarjo  1/2  │
│    │ └─────────────────┘└────────────────────────────────┘└────────────────┘
│    │ ┌ Matriks FEFO per gudang × batch + suhu °C + legenda ─────────────────┐
│    │ └───────────────────────────────────────────────────────────────────────┘
│    │ ┌ Advisor: aksi teratas (Rp) ─┐┌ Log Gate-In + thumbnail foto plat ───┐
└────┘
```
- Filter: gudang (semua / salah satu) dan rentang tanggal. Semua kartu mengikuti filter.
- Klik kotak FEFO → detail batch (SKU, qty, kedaluwarsa, nilai Rp).
- Klik thumbnail di log Gate-In → foto ukuran penuh.

### 10.3 Portal Sopir (mobile-first)
- Satu kolom, tombol besar, teks pendek. Isian: Nama, No. WhatsApp, Gudang, Tanggal, Plat Nomor, Kode Booking, Foto truk/plat (kamera langsung terbuka di HP, bisa pilih dari galeri), Foto dokumen kode booking (opsional).
- Saat memilih gudang dan tanggal, sisa kuota langsung terlihat ("Sisa 1 slot" / "Penuh").
- Hasil: layar **DITERIMA** (kode gate pass besar + pratinjau WA) atau **DITOLAK** (alasan + alternatif yang bisa diketuk untuk langsung mengisi ulang + pratinjau WA).

### 10.4 Gaya visual
- Latar `#F2F3F5`, kartu putih / `#F7F7F8`, radius 24 px, tanpa bayangan berat.
- Tinta utama hampir hitam `#1C1C1E`; **lime `#D4F36B` hanya sebagai aksen merek** (sorotan, badge kenaikan, tombol aktif).
- Warna status FEFO terpisah dan hanya dipakai untuk status: hijau `#2E9E5B`, kuning `#E8A317`, merah `#D64545`, hitam `#111111`.
- Font Geist, angka tabular. Angka KPI besar dengan ketebalan ringan; judul dua tingkat (tipis abu + tebal) seperti referensi.
- Tanpa emoji, tanpa gradien hiasan. Teks memakai satuan nyata (karton, palet, °C, jam, Rp).
- Setiap kartu punya keadaan kosong, memuat, dan error yang ditulis dengan bahasa jelas.

### 10.5 Keterbacaan untuk orang awam (syarat tambahan pemilik, 27 Nov 2026)
Target: orang awam memahami **seluruh** elemen dasbor dalam **< 5 menit**, dengan kualitas setara produk perusahaan internasional.
- **Tidak ada ikon tanpa label.** Rail navigasi menampilkan teks di bawah/samping ikon (atau label selalu terlihat saat lebar layar cukup).
- **Warna tidak pernah jadi satu-satunya penanda.** Status FEFO selalu disertai kata ("Aman", "Waspada", "Kritis", "Expired") dan penanda struktural (posisi zona di rak umur simpan, arsiran untuk Expired) — bukan simbol hias (keputusan unslop, 27 Nov 2026); suhu "Normal"/"Menyimpang" ditulis, bukan hanya titik warna.
- **Setiap angka punya konteks:** satuan, pembanding (target / periode lalu), dan arah baik-buruk ("lebih rendah lebih baik").
- **Setiap istilah teknis** (FEFO, Value at Risk, Lead Time, Demurrage, Cycle Count, Gate Pass, Surat Jalan) punya keterangan satu kalimat di kartu dan penjelasan lengkap lewat tombol "?" (popover yang bisa diakses keyboard).
- **Panel "Cara membaca dasbor ini"** (bisa ditutup, diingat lewat localStorage) berisi 4–5 langkah singkat, plus satu legenda warna global.
- **Konsistensi:** satu format Rupiah, satu format tanggal Indonesia, satu set warna status, satu gaya ikon garis, satu keluarga huruf.
- **Uji keterbacaan:** agen penguji baru tanpa konteks diberi screenshot dasbor dan harus menjawab 10 pertanyaan awam (mis. "Gudang mana paling berisiko rugi?", "Berapa truk yang masih bisa datang ke Mojokerto hari ini?", "Apa arti kotak hitam?") dengan benar ≥ 9/10; ditambah uji ke 3 orang nyata oleh pemilik.

## 11. Kualitas dan pengujian

- Uji unit: kategori FEFO, Value at Risk, rumus KPI, pencarian alternatif slot, perhitungan advisor.
- Uji kuota serentak: dua pendaftaran bersamaan untuk slot terakhir → tepat satu diterima.
- Uji end-to-end (Playwright): alur sopir diterima dan ditolak, di ukuran HP.
- Halaman `/` terbuka cepat di Netlify (target Lighthouse Performance ≥ 90 di desktop).
- Uji 60 detik ke 3 orang (lihat §1).

## 12. Diserahkan ke builder

- Library grafik dan komponen (boleh shadcn/ui asal diberi gaya sesuai §10.4).
- ORM / cara akses Postgres, struktur folder, mekanisme reset harian (mis. Netlify Scheduled Function).
- Daftar SKU dan harga rinci, nama perusahaan dan pabrik fiktif, jarak rute.
- Teks lengkap halaman Studi Kasus (draf ditinjau pemilik proyek).

## 13. Keputusan yang diambil Claude (bisa dikoreksi pemilik)

- Pintu masuk link langsung ke Control Tower, bukan landing page.
- Perusahaan fiktif, tanpa merek nyata.
- Value at Risk = Merah + Hitam; Kuning ditampilkan terpisah sebagai Nilai Waspada.
- Slot jam bongkar 08.00–11.00 dan 13.00–16.00; batas maju 14 hari.
- Biaya menginap Rp 750.000/truk/malam sebagai asumsi awal.
- Reset demo harian dan penyamaran nomor WA.
- Sandbox per pengunjung di demo online (hasil review: mencegah demo "rusak" diisi orang lain).
- Kode Booking = nomor Surat Jalan yang divalidasi.
- Status booking Terjadwal / Tiba / Selesai / Tidak datang, diubah dari Log Gate-In.
- Angka utama demurrage dari riwayat seed 30 hari (unik per plat × tanggal).
- Zona chilled dan frozen terpisah per gudang, suhu tiap 10 menit.
- Alternatif gudang lain hanya cadangan dengan label re-route.
