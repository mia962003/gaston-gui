import type { Day } from './db'

// Gaston's day starts at 5am (Brazil time on his phone): before 5am it's still "yesterday"
// for the daily review, the streak and the mot du jour.
export const DAY_STARTS_AT = 5
const appDay = (d: Date) => new Date(d.getTime() - DAY_STARTS_AT * 3600_000)

export const dayKey = (d = new Date()) => {
  const a = appDay(d)
  return `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, '0')}-${String(a.getDate()).padStart(2, '0')}`
}

export const addDays = (d: Date, n: number) => { const c = new Date(d); c.setDate(c.getDate() + n); return c }

// "16 novembre"
export function dayMonth(d = new Date()) {
  return appDay(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
}

// "Vendredi 20 novembre"
export function dayLong(d = new Date()) {
  const s = appDay(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// "Bon lundi !"
export function greeting(d = new Date()) {
  return `Bon ${appDay(d).toLocaleDateString('fr-FR', { weekday: 'long' })}\u00a0!`
}

// Posts and articles "today": since 2am on his phone (6am in France)
export function sinceTwoAm(iso: string, now = new Date()) {
  const start = new Date(now); start.setHours(2, 0, 0, 0)
  if (now < start) start.setDate(start.getDate() - 1)
  return new Date(iso) >= start
}

// Monday = 0 ... Sunday = 6
export const weekIndex = (d = new Date()) => (appDay(d).getDay() + 6) % 7

export function weekDone(days: Day[], today = new Date()): boolean[] {
  const done = new Set(days.filter(d => d.done).map(d => d.date))
  const monday = addDays(today, -weekIndex(today))
  return Array.from({ length: 7 }, (_, i) => done.has(dayKey(addDays(monday, i))))
}

// Days in a row with the review finished. Today counts once done; until then the streak from yesterday still stands.
export function streak(days: Day[], today = new Date()): number {
  const done = new Set(days.filter(d => d.done).map(d => d.date))
  let n = 0
  let d = done.has(dayKey(today)) ? today : addDays(today, -1)
  while (done.has(dayKey(d))) { n++; d = addDays(d, -1) }
  return n
}
