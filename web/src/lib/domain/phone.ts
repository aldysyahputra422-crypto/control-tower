/** Normalisasi nomor HP Indonesia ke '62…'. null bila tidak valid. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/[^\d]/g, '')
  if (d.startsWith('0')) d = '62' + d.slice(1)
  else if (d.startsWith('8')) d = '62' + d
  if (!/^628\d{8,11}$/.test(d)) return null
  return d
}

/** '6281234566789' → '0812****6789' */
export function maskPhone(p62: string): string {
  const local = '0' + p62.replace(/^62/, '')
  return `${local.slice(0, 4)}****${local.slice(-4)}`
}

export function toChatId(p62: string): string {
  return `${p62}@c.us`
}
