import { db, wordKey } from './db'
import { PACKS } from './data/packs'
import jour from './data/motsDuJour.json'
import { firstEn, firstPt, fold, lookup } from './dict'
import fixed from './data/fixedWords.json'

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

// Words whose dictionary translations were fixed by hand (slang, "sou" -> "Sou"...): see scripts/dict/fixes.tsv
const FIXED = new Set((fixed as string[]).map(wordKey))

// Runs at every launch, in the background:
// - cards saved before examples existed (or saved offline) get their sentence
// - cards saved from the dictionary with a translation since corrected get the new one
export async function repairCards() {
  for (const w of await db.words.toArray()) {
    if (w.source === 'demo') continue
    const patch: { example?: string; pt?: string; en?: string } = {}
    if (!w.example) { const x = await exampleFor(w.fr); if (x) patch.example = x }
    const k = wordKey(w.fr)
    const selfOnly = !w.pt && !!w.en && fold(w.en) === fold(k) // "sou" -> "Sou"
    if (w.source !== 'hand' && (FIXED.has(k) || selfOnly)) {
      try {
        const l = (await lookup(w.fr)).find(h => !h.form)?.lemma
        if (l) { const pt = firstPt(l), en = firstEn(l); if (pt !== w.pt || en !== w.en) Object.assign(patch, { pt, en }) }
      } catch { /* offline: next launch */ }
    }
    if (Object.keys(patch).length) await db.words.update(w.id!, patch)
  }
}
