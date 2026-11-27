#!/bin/sh
# Menjaga layout iCloud-aman: node_modules dan .next harus symlink ke *.nosync.
# npm install mengganti symlink dengan direktori nyata; skrip ini memulihkannya (dipanggil dari postinstall).
cd "$(dirname "$0")/.." || exit 1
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
