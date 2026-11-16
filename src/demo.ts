import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import { db } from './db'
import { addDays, dayKey } from './dates'

// Example content shown during the guide on a fresh install, so he sees the app as it looks in use.
// Everything is marked and removed when the guide ends (and on every launch, in case it was interrupted).
const WORDS: [string, string, string, string, string | null, boolean][] = [
  // fr, pos, pt, en, pack, already reviewed
  ['se débrouiller', 'v.', 'virar-se', 'to manage', 'verbes', true],
  ['rater', 'v.', 'perder, falhar', 'to miss, to fail', 'verbes', true],
  ['flâner', 'v.', 'passear', 'to stroll', 'verbes', false],
  ['épuisé', 'adj.', 'exausto', 'exhausted', 'adjectifs', true],
  ['chouette', 'adj.', 'legal', 'great, cool', 'adjectifs', false],
  ['volontiers', 'adv.', 'com prazer', 'gladly', 'adverbes', true],
  ['avoir la flemme', 'loc.', 'ter preguiça', 'to not feel like it', 'expressions', true],
  ['ça marche', 'loc.', 'combinado', 'sounds good', 'expressions', false],
  ['la boulangerie', 'n.f.', 'a padaria', 'the bakery', null, false],
  ['le quotidien', 'n.m.', 'o dia a dia', 'daily life', null, true],
]

export async function seedDemo() {
  if (await db.words.count()) return // he already has words: show his own
  const now = Date.now()
  const f = fsrs()
  await db.words.bulkAdd(WORDS.map(([fr, pos, pt, en, packId, seen], i) => {
    const srs = seen ? f.next(createEmptyCard(new Date(now - 3 * 86400_000)), new Date(now - 3 * 86400_000), Rating.Good).card : undefined
    return { fr, pos, pt, en, packId, source: 'demo' as const, createdAt: now - i * 3600_000, due: seen ? now - 3600_000 : 0, srs }
  }))
  // a few days in a row, for the streak
  // a few days in a row for the streak, and today's review started
  for (let i = 0; i <= 4; i++) {
    const date = dayKey(addDays(new Date(), -i))
    if (!(await db.days.get(date))) await db.days.put({ date, reviewed: i ? 8 : 3, done: i > 0, demo: true })
  }
}

export async function clearDemo() {
  await db.words.filter(w => w.source === 'demo').delete()
  await db.days.filter(d => !!d.demo).delete()
}
