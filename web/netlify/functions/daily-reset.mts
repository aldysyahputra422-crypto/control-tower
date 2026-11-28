import { dailyReset } from '../../src/lib/demo/reset'
import { todayWIB } from '../../src/lib/domain/dates'

// Reset demo setiap hari pukul 00.00 WIB (17.00 UTC).
export default async function handler(): Promise<Response> {
  const today = todayWIB()
  await dailyReset(today)
  console.log(`daily-reset selesai untuk ${today}`)
  return new Response(`ok ${today}`)
}

export const config = { schedule: '0 17 * * *' }
