import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import { db } from './db'
import { addDays, dayKey } from './dates'

// Example content shown during the guide on a fresh install, so he sees the app as it looks in use.
// Everything is marked and removed when the guide ends (and on every launch, in case it was interrupted).
const WORDS: [string, string, string, string, string | null, boolean][] = [
  // fr, pos, pt, en, pack, already reviewed (the sentence is in EXAMPLES)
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

const EXAMPLES: Record<string, string> = {
  'se débrouiller': 'Je ne parle pas parfaitement, mais je me débrouille.',
  'rater': 'J’ai raté le train de cinq minutes.',
  'flâner': 'On a flâné dans les rues du vieux Lyon.',
  'épuisé': 'Je suis épuisé après cette longue journée.',
  'chouette': 'On a passé une soirée vraiment chouette.',
  'volontiers': 'Je viendrai volontiers à ta fête.',
  'avoir la flemme': 'J’ai la flemme de faire la vaisselle.',
  'ça marche': 'On se voit à huit heures ? Ça marche !',
  'la boulangerie': 'Je passe à la boulangerie acheter une baguette.',
  'le quotidien': 'Le vélo fait partie de mon quotidien.',
}

export async function seedDemo() {
  if (await db.words.count()) return // he already has words: show his own
  const now = Date.now()
  const f = fsrs()
  await db.words.bulkAdd(WORDS.map(([fr, pos, pt, en, packId, seen], i) => {
    const srs = seen ? f.next(createEmptyCard(new Date(now - 3 * 86400_000)), new Date(now - 3 * 86400_000), Rating.Good).card : undefined
    return { fr, pos, pt, en, example: EXAMPLES[fr], packId, source: 'demo' as const, createdAt: now - i * 3600_000, due: seen ? now - 3600_000 : 0, srs }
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
