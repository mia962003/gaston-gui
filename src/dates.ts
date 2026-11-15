import type { Day } from './db'

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const addDays = (d: Date, n: number) => { const c = new Date(d); c.setDate(c.getDate() + n); return c }

// "Vendredi 13 novembre"
export function longDate(d = new Date()) {
  const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// Monday = 0 ... Sunday = 6
export const weekIndex = (d = new Date()) => (d.getDay() + 6) % 7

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
