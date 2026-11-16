import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs'
import type { Settings, Word } from './db'

// Spaced repetition with FSRS: each rating sets when the card comes back.
// "Intensif" asks for a higher recall rate, so cards come back sooner.

export const RATINGS: { grade: Grade; label: string; color: string }[] = [
  { grade: Rating.Again, label: 'À revoir', color: 'var(--red)' },
  { grade: Rating.Hard, label: 'Difficile', color: '#B86A12' },
  { grade: Rating.Good, label: 'Bien', color: '#1F9D6B' },
  { grade: Rating.Easy, label: 'Facile', color: 'var(--blue)' },
]

const schedulers = new Map<string, ReturnType<typeof fsrs>>()
function scheduler(rhythm: Settings['rhythm']) {
  if (!schedulers.has(rhythm)) {
    schedulers.set(rhythm, fsrs(generatorParameters({
      request_retention: rhythm === 'intensive' ? 0.95 : 0.9,
      enable_fuzz: true, learning_steps: ['10m'], relearning_steps: ['10m'],
    })))
  }
  return schedulers.get(rhythm)!
}

// Cards saved in a backup come back with their dates as text
export function cardOf(w: Word): Card {
  if (!w.srs) return createEmptyCard(new Date())
  const c = w.srs as Card
  return { ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined }
}

export function preview(w: Word, rhythm: Settings['rhythm'], now = new Date()) {
  const r = scheduler(rhythm).repeat(cardOf(w), now)
  return Object.fromEntries(RATINGS.map(({ grade }) => [grade, r[grade].card])) as Record<Grade, Card>
}

// "10 min", "3 h", "8 j", "2 mois", "1 an"
export function interval(from: Date, to: Date) {
  const min = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60000))
  if (min < 60) return `${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h`
  const d = Math.round(h / 24)
  if (d < 31) return `${d} j`
  const m = Math.round(d / 30.4)
  if (m < 12) return `${m} mois`
  const y = Math.round(d / 365)
  return `${y} an${y > 1 ? 's' : ''}`
}

/* ---------- checking a written answer ---------- */

const clean = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\(.*?\)/g, ' ').replace(/^(to|the|a|an|o|a|os|as|um|uma)\s+/, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

// Every accepted answer: "pegar, tomar" -> ["pegar", "tomar"]; "to miss" also accepts "miss"
export function answers(w: Word): string[] {
  return [w.pt, w.en].filter(Boolean).flatMap(t => t.split(/[,;/]| ou | or /)).map(clean).filter(Boolean)
}

function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

export type Verdict = 'ok' | 'near' | 'bad'

// Exact (accents and "to"/"o" don't matter), a typo or two (if typos are tolerated), or wrong
// `more`: other meanings from the dictionary ("la taille" -> tamanho, but also altura, cintura)
export function check(typed: string, w: Word, tolerateTypos: boolean, more: string[] = []): { verdict: Verdict; closest: string } {
  const t = clean(typed)
  const opts = answers(w)
  const extra = more.flatMap(x => x.split(/[,;/]| ou | or /)).map(clean).filter(Boolean)
  // an exact match with another real meaning counts as right
  const hit = extra.find(a => a === t)
  if (t && hit) return { verdict: 'ok', closest: hit }
  if (!t || opts.length === 0) return { verdict: 'bad', closest: '' }
  let best = { d: Infinity, a: '' }
  for (const a of opts) { const d = lev(t, a); if (d < best.d) best = { d, a } }
  if (best.d === 0) return { verdict: 'ok', closest: best.a }
  const allowed = best.a.length <= 4 ? 1 : 2
  if (tolerateTypos && best.d <= allowed) return { verdict: 'near', closest: best.a }
  return { verdict: 'bad', closest: best.a }
}

// Reverse cards: the answer is the French word. "boulangerie" is accepted for "la boulangerie", "réveiller" for "se réveiller".
export function checkFrench(typed: string, w: Word, tolerateTypos: boolean): { verdict: Verdict; closest: string } {
  const f = (x: string) => x.normalize('NFC').toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim()
  const full = f(w.fr)
  const bare = full.replace(/^(le |la |les |l'|un |une |des |se |s')/, '')
  const t = f(typed).replace(/^(le |la |les |l'|un |une |des |se |s')/, '')
  if (!t) return { verdict: 'bad', closest: '' }
  const fold = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (t === bare) return { verdict: 'ok', closest: fold(full) }
  const d = lev(fold(t), fold(bare)) + (fold(t) === fold(bare) ? 1 : 0) // a missing accent counts as a small mistake
  if (tolerateTypos && d <= (bare.length <= 4 ? 1 : 2)) return { verdict: 'near', closest: fold(full) }
  return { verdict: 'bad', closest: fold(full) }
}
