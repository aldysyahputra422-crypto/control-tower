# Putaran poles tipis — dasbor & studi kasus (28 Nov 2026)

## Maksud
Pengunjung awam (HR/GM) yang melihat sekilas merasa: kompleksnya bagus, tapi terlalu penuh teks, tanpa pembatas, warna dan grafik terlalu pucat, penjelasan tambahan terasa buatan AI, studi kasus terlalu teknis. Tata letak dan gaya yang ada **dipertahankan** — pemilik menilai sudah mantap. Ini poles, bukan desain ulang.

## Pendekatan
- A. Poles di tempat (dipilih pemilik).
- B. Restrukturisasi jadi 4 bab berpita — dibuat mockup, **ditolak** ("ai slop", tata letak asli lebih baik).
- C. Tema gelap ruang kontrol — dibuang (menurunkan keterbacaan, generik).

## Yang berubah
1. **Pembatas antarbagian:** batas kartu dan pemisah internal sedikit lebih tegas (hairline lebih gelap); tidak ada pita/blok warna baru, tidak ada perubahan grid.
2. **Kontras:** teks sekunder dan label grafik satu langkah lebih gelap; warna status (Kritis/Waspada/Aman) sedikit lebih jenuh agar terbaca, tetap palet unslop.
3. **Grafik:** garis bantu tipis, angka nilai langsung di/di ujung batang, garis target jelas (lead time, rute terlambat). Bentuk grafik tetap.
4. **Tur gelap menggantikan panel "Cara membaca":** sorotan satu bagian per langkah dengan latar gelap, 5–6 langkah, muncul sekali saat kunjungan pertama (diingat di localStorage), bisa dilewati, tombol "Cara membaca" di strip atas memutarnya ulang. Pustaka `driver.js` (MIT) dimuat dinamis hanya saat tur berjalan. Dapat dioperasikan dengan keyboard; Esc menutup.
5. **Tombol "?" dipangkas** dari 15 menjadi hanya istilah yang benar-benar asing (FEFO, nilai terancam/VaR, demurrage, Gate Pass). Sisanya cukup padanan awam di judul yang sudah ada.
6. **Kartu Demurrage:** kalimat "Di sesi demo Anda: belum ada truk yang ditolak." diganti tautan "Coba jadi sopir di gudang yang penuh →" ke `/checkin` dengan kode demo Kejayan (pasti ditolak). Setelah ada penolakan: "1 truk ditolak di demo Anda".
7. **Bahasa:** semua teks dasbor dan studi kasus ditulis ulang dengan suara praktisi gudang/logistik berpengalaman: kalimat pendek, kesimpulan dulu, tanpa kata promosi. Dihapus: semua penyebutan AI/penguji AI, istilah teknis yang tak perlu bagi orang operasional.
8. **Studi kasus:** bagian teknis (OpenWA, Baileys, sandbox, uji) dipindah ke README/GitHub. Di halaman cukup "Sopir langsung menerima kabar lewat WhatsApp". Video diganti **gambar simulasi percakapan WhatsApp** (diterima & ditolak) — dibuat sebagai komponen statis, bukan rekaman.
9. **"Powered by Netlify":** bukan dari kode; badge/HUD Netlify dimatikan pemilik di pengaturan situs (dipandu).

## Bukan tujuan
Mengubah grid, logika bisnis, warna merek, atau menambah fitur baru selain tautan di kartu Demurrage. Video animasi end-to-end dibuat terpisah nanti.

## Batasan
- Jaminan §10.5 (status tidak hanya lewat warna, teks ≥ 12 px, kontras ≥ 4,5:1) tetap.
- Mobile Lighthouse tidak boleh turun dari hasil fix wave.
- Dikerjakan setelah fix wave yang sedang berjalan selesai (file yang sama).

## Diserahkan ke pembangun
Nilai warna persisnya, urutan langkah tur, teks final per kartu (mengikuti suara di atas), bentuk gambar chat WA.
