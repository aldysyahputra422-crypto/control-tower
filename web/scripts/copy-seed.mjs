// Salin CSV seed ke web/seed/ sebelum build supaya ikut di-bundel ke scheduled function
// (functions.included_files = ["seed/*.csv"]). Path di luar base dir ("../pipeline/...")
// tidak dijamin dibaca Netlify, jadi disalin ke dalam base. web/seed/ di-gitignore.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.resolve(root, '../pipeline/out/seed')
const dest = path.join(root, 'seed')
if (!fs.existsSync(src)) {
  console.error(`copy-seed: ${src} tidak ada`)
  process.exit(1)
}
fs.mkdirSync(dest, { recursive: true })
let n = 0
for (const f of fs.readdirSync(src)) {
  if (!f.endsWith('.csv')) continue
  fs.copyFileSync(path.join(src, f), path.join(dest, f))
  n++
}
console.log(`copy-seed: ${n} CSV -> ${dest}`)
