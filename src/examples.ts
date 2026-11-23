import { db, wordKey } from './db'
import { PACKS } from './data/packs'
import jour from './data/motsDuJour.json'
import { lookup } from './dict'

// Every card shows a sentence using its word. Where one comes from, in order:
// the sentence he read it in (set when he saves it), Gaston's own sentences (packs, word of the day),
// the dictionary's example, then a sentence the dictionary borrowed for it.
const ours = new Map<string, string>()
for (const w of [...PACKS.flatMap(p => p.words), ...(jour as { fr: string; example?: string }[])]) {
  if (w.example && !ours.has(wordKey(w.fr))) ours.set(wordKey(w.fr), w.example)
}

export async function exampleFor(fr: string): Promise<string | undefined> {
  const mine = ours.get(wordKey(fr))
  if (mine) return mine
  try {
    const hits = await lookup(fr)
    for (const h of hits) {
      const x = h.lemma.m.find(m => m.x)?.x ?? h.lemma.b
      if (x) return x
    }
  } catch { /* offline: try again next time */ }
  return undefined
}

// Cards saved before this existed (or saved offline) get their sentence in the background
export async function fillMissingExamples() {
  const missing = (await db.words.toArray()).filter(w => !w.example && w.source !== 'demo')
  for (const w of missing) {
    const x = await exampleFor(w.fr)
    if (x) await db.words.update(w.id!, { example: x })
  }
}
