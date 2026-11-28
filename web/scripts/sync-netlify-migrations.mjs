// Salin migrasi Drizzle (web/drizzle, sumber kebenaran untuk drizzle-kit & migrate lokal) ke
// netlify/database/migrations dengan nama `<YYYYMMDDHHMMSS>_<slug>.sql` dari `when` di _journal.json.
// Netlify Database menerapkan folder itu saat deploy (urut leksikografis). Jangan edit file yang
// sudah diterapkan; buat migrasi baru lewat `npm run db:generate` (otomatis menjalankan skrip ini).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function netlifyName(entry) {
  const ts = new Date(entry.when).toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const slug = entry.tag.replace(/^\d+_/, '').toLowerCase().replace(/[^a-z0-9_-]/g, '_')
  return `${ts}_${slug}.sql`
}

export function plan(dir = root) {
  const journal = JSON.parse(fs.readFileSync(path.join(dir, 'drizzle/meta/_journal.json'), 'utf8'))
  return [...journal.entries]
    .sort((a, b) => a.idx - b.idx)
    .map((e) => ({ from: path.join(dir, 'drizzle', `${e.tag}.sql`), to: path.join(dir, 'netlify/database/migrations', netlifyName(e)) }))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const items = plan()
  fs.mkdirSync(path.join(root, 'netlify/database/migrations'), { recursive: true })
  for (const { from, to } of items) {
    const src = fs.readFileSync(from)
    if (fs.existsSync(to) && !fs.readFileSync(to).equals(src)) {
      console.error(`sync-netlify-migrations: ${path.basename(to)} sudah ada dan berbeda; migrasi yang sudah diterapkan tidak boleh diubah.`)
      process.exit(1)
    }
    fs.writeFileSync(to, src)
  }
  console.log(`sync-netlify-migrations: ${items.length} migrasi -> netlify/database/migrations`)
}
