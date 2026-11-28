#!/bin/sh
# Opsional, khusus lingkungan penulis (repo di folder iCloud): node_modules dan .next dijadikan symlink ke *.nosync
# supaya tidak ikut sinkron. npm install mengganti symlink dengan direktori nyata; skrip ini memulihkannya
# (dipanggil dari postinstall). Tidak melakukan apa-apa kecuali CT_NOSYNC=1.
if [ "$CT_NOSYNC" != "1" ]; then exit 0; fi
if [ -n "$CI" ] || [ -n "$NETLIFY" ] || [ "$(uname)" != "Darwin" ]; then exit 0; fi
cd "$(dirname "$0")/.." || { echo "nosync: gagal cd ke root web, dilewati" >&2; exit 0; }
for d in node_modules .next; do
  if [ -L "$d" ]; then continue; fi
  if [ -d "$d" ]; then
    rm -rf "$d.nosync"
    mv "$d" "$d.nosync"
  else
    mkdir -p "$d.nosync"
  fi
  ln -s "$d.nosync" "$d"
done
