import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSettings, reviewLimit } from './db'
import { dayKey } from './dates'

// What today's review holds: cards that are due again, plus new cards up to his daily limit
// (5, 10 or 20 new words a day, chosen in onboarding). Words never reviewed have no `srs` yet.
export interface Queue { reviews: number; news: number; total: number; newLeft: number }

export async function todayQueue(packId?: string): Promise<Queue> {
  const [words, settings, day] = await Promise.all([db.words.toArray(), getSettings(), db.days.get(dayKey())])
  const now = Date.now()
  const pool = packId ? words.filter(w => w.packId === packId) : words
  const due = pool.filter(w => w.srs && w.due <= now).length
  // the daily limit on cards already seen (a pack opened on its own isn't limited); the rest waits for tomorrow
  const reviewsDone = Math.max(0, (day?.reviewed ?? 0) - (day?.newSeen ?? 0))
  const reviews = packId ? due : Math.min(due, Math.max(0, reviewLimit(settings) - reviewsDone))
  const fresh = pool.filter(w => !w.srs).length
  const newLeft = Math.max(0, settings.minutes - (day?.newSeen ?? 0))
  const news = Math.min(fresh, newLeft)
  return { reviews, news, total: reviews + news, newLeft }
}

export function useQueue(): Queue | undefined {
  return useLiveQuery(() => todayQueue(), [])
}
