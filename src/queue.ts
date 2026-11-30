import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSettings, reviewLimit } from './db'
import { dayKey } from './dates'

// What today's review holds: cards that are due again, plus new cards up to his daily limit
// (3, 5, 8 or 10 new words a day, chosen in Profil). Words never reviewed have no `srs` yet.
export interface Queue { reviews: number; news: number; total: number; newLeft: number }

export async function todayQueue(packId?: string): Promise<Queue> {
  const [words, settings, day] = await Promise.all([db.words.toArray(), getSettings(), db.days.get(dayKey())])
  const now = Date.now()
  const pool = packId ? words.filter(w => w.packId === packId) : words
  const due = pool.filter(w => w.srs && w.due <= now).length
  // one daily limit for every card, new words included (a pack opened on its own isn't limited); the rest waits for tomorrow.
  // New words come first, so the day's new words are never pushed out by a pile of reviews.
  const room = packId ? Infinity : Math.max(0, reviewLimit(settings) - (day?.reviewed ?? 0))
  const fresh = pool.filter(w => !w.srs).length
  const newLeft = Math.max(0, settings.minutes - (day?.newSeen ?? 0))
  const news = Math.min(fresh, newLeft, room)
  const reviews = Math.min(due, room - news)
  return { reviews, news, total: reviews + news, newLeft }
}

export function useQueue(): Queue | undefined {
  return useLiveQuery(() => todayQueue(), [])
}
