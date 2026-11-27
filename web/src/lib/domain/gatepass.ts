/** 'GP-SDA-021226-1' = kode gudang, DDMMYY, slot. */
export function gatePass(code: string, date: string, slot: 1 | 2): string {
  const [y, m, d] = date.split('-')
  return `GP-${code}-${d}${m}${y.slice(2)}-${slot}`
}
