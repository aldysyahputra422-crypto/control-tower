# Control Tower Multi-Gudang & Cold-Chain

Data: DataCo SMART SUPPLY CHAIN FOR BIG DATA ANALYSIS, Constante et al., Mendeley Data, CC BY 4.0, https://data.mendeley.com/datasets/8gx2fvg2k6/5

## Local setup

Repo ada di `~/Documents` (iCloud). Folder berat memakai konvensi `.nosync` agar tidak disinkronkan dan tidak kena flag hidden macOS:
`web/node_modules -> node_modules.nosync`, `web/.next -> .next.nosync`, `pipeline/.venv -> .venv.nosync` (semua symlink, di-gitignore).
`npm install` mengganti symlink `node_modules` dengan direktori nyata; skrip `web/scripts/nosync.sh` (dipanggil lewat `postinstall`) memulihkannya otomatis, jadi `npm install` aman dijalankan kapan saja (diverifikasi dua kali berturut-turut). Pada checkout baru `npm install` langsung membuat layout ini. Untuk `pipeline/.venv` buat manual: `mv .venv .venv.nosync && ln -s .venv.nosync .venv`.

**Postgres (Postgres.app 17, kompatibel dengan 16 dan Neon).** Homebrew tidak bisa memasang postgresql@16 di macOS 14 (cmake gagal build), jadi dipakai binary Postgres.app. Setup satu kali:

    B=/Applications/Postgres.app/Contents/Versions/17/bin
    D="$HOME/Library/Application Support/Postgres/var-17"
    $B/initdb -D "$D" -U $(whoami) --auth=trust -E UTF8 --locale=en_US.UTF-8
    $B/pg_ctl -D "$D" -l "$D/server.log" -o "-p 5432" -w start
    $B/createdb control_tower && $B/createdb control_tower_test

Start/stop berikutnya: `$B/pg_ctl -D "$D" -l "$D/server.log" -w start` dan `$B/pg_ctl -D "$D" stop`. Tidak ada login item.

**Web** (Node 24 via nvm): `cd web && npm install`, salin `.env.example` ke `.env.local` (isi dua URL DB), lalu
`npm run db:migrate && npm run db:seed` (seed digeser ke hari ini WIB), `npm test`, `npm run dev`.
