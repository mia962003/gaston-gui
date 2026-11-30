// Gaston's dictionary: built from French Wiktionary by the "Dictionnaire" GitHub job (scripts/dict).
// It's split into small files by the first two letters (public/dict/ch.json...), downloaded when needed and kept for offline use.

export interface Meaning { l: string; pt: string[]; en: string[]; x?: string }
export interface Lemma { w: string; p: string; m: Meaning[]; a?: string; i?: string; b?: string } // b: a sentence borrowed for the card when Wiktionary has none (scripts/dict/borrow.py)
export interface Form { w: string; of: string; t: string }
type Entry = Lemma | Form
export const isForm = (e: Entry): e is Form => 'of' in e

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const shardOf = (key: string) => {
  const f = fold(key).replace(/[^a-z]/g, '').slice(0, 2)
  return f.length === 2 ? f : f ? `${f}_` : '__'
}

const cache = new Map<string, Promise<Record<string, any>>>() // eslint-disable-line @typescript-eslint/no-explicit-any
// at most 3 translations per language for each meaning
const trim = (data: Record<string, Entry[]>) => {
  for (const es of Object.values(data)) for (const e of es) if (!isForm(e)) for (const m of e.m) { m.pt = m.pt.slice(0, 3); m.en = m.en.slice(0, 3) }
  return data
}
function load(shard: string): Promise<Record<string, Entry[]>> {
  if (!cache.has(shard)) {
    cache.set(shard, fetch(`/dict/${shard}.json`).then(r => (r.ok ? r.json() : {})).then(trim).catch(() => {
      cache.delete(shard) // offline and never downloaded: try again next time
      return {}
    }))
  }
  return cache.get(shard)!
}

// "Le Chat", "chat", "l'oiseau", "se débrouiller" all find their entry
function keysFor(q: string) {
  const k = q.toLowerCase().replace(/’/g, "'").trim()
  const bare = k.replace(/^(le |la |les |l'|un |une |des )/, '')
  return [...new Set([k, bare])]
}

export interface Hit { lemma: Lemma; form?: Form }

// Exact lookup of a French word (or one of its forms: "raté" -> rater, participe passé)
export async function lookup(word: string): Promise<Hit[]> {
  const hits: Hit[] = []
  for (const k of keysFor(word)) {
    const data = await load(shardOf(k))
    const exact = data[k] ?? Object.entries(data).find(([key]) => fold(key) === fold(k))?.[1] ?? []
    for (const e of exact) {
      if (!isForm(e)) { hits.push({ lemma: e }); continue }
      const base = (await load(shardOf(e.of)))[e.of.toLowerCase()]?.filter(x => !isForm(x)) as Lemma[] | undefined
      base?.forEach(l => hits.push({ lemma: l, form: e }))
    }
    if (hits.length) break
  }
  // a lemma and its own form can both point to the same entry: keep one
  const seen = new Set<string>()
  return hits.filter(h => { const id = h.lemma.w + h.lemma.p; if (seen.has(id)) return false; seen.add(id); return true })
}

function lev(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

// Portuguese or English -> French ("gato" -> chat)
async function reverse(q: string): Promise<Hit[]> {
  const k = fold(q).replace(/^(to|the|a|an|o|os|as|um|uma) /, '')
  const sh = shardOf(k)
  if (!cache.has('r/' + sh)) cache.set('r/' + sh, fetch(`/dict/r/${sh}.json`).then(r => (r.ok ? r.json() : {})).catch(() => { cache.delete('r/' + sh); return {} }))
  const keys: string[] = (await cache.get('r/' + sh)!)[k] ?? []
  return (await Promise.all(keys.map(lookup))).flat()
}

// Search box: exact match first, then words starting the same way, then close spellings ("Tu voulais dire…")
export async function search(q: string): Promise<{ exact: Hit[]; near: Lemma[] }> {
  const fr = await lookup(q)
  const exact = fr.length ? fr : await reverse(q)
  const k = keysFor(q).at(-1)!
  const fk = fold(k)
  if (fk.length < 2) return { exact, near: [] }
  const data = await load(shardOf(k))
  const lemmas = Object.entries(data).flatMap(([key, es]) => es.filter(e => !isForm(e)).map(e => ({ key: fold(key), e: e as Lemma })))
  const taken = new Set(exact.map(h => h.lemma.w))
  const starts = lemmas.filter(x => x.key.startsWith(fk) && x.key !== fk).sort((a, b) => a.key.length - b.key.length)
  const close = exact.length ? [] : lemmas.filter(x => lev(x.key, fk) <= 2).sort((a, b) => lev(a.key, fk) - lev(b.key, fk))
  const near = [...close, ...starts].map(x => x.e).filter(e => !taken.has(e.w) && taken.add(e.w)).slice(0, exact.length ? 3 : 6)
  return { exact, near }
}

// How the word goes on a card: nouns get their article ("la boulangerie", "l'oiseau")
export function cardWord(l: Lemma) {
  if (!l.p.startsWith('n.') || l.p === 'n. pr.') return l.w
  if (/^[aeiouyhâàéèêëîïôûü]/i.test(l.w)) return `l’${l.w}`
  return (l.p === 'n.f.' ? 'la ' : 'le ') + l.w
}

export const firstPt = (l: Lemma) => l.m.flatMap(m => m.pt).slice(0, 2).join(', ')
export const firstEn = (l: Lemma) => l.m.flatMap(m => m.en).slice(0, 2).join(', ')

// Real recording when Wiktionary has one, otherwise the iPhone's French voice
// One player, reused: iPhone only lets a page play sound from an element a tap has already unlocked
let player: HTMLAudioElement | null = null
export function say(text: string, audio?: string) {
  // iPhone: play as media, so the silent switch doesn't mute it (Safari 17+; ignored elsewhere)
  try { const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (s) s.type = 'playback' } catch { /* older iOS */ }
  let spoken = false
  const speak = () => {
    if (spoken) return
    spoken = true
    try {
      speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'fr-FR'; u.rate = .9
      const v = speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').startsWith('fr-FR')) ?? speechSynthesis.getVoices().find(v => v.lang.startsWith('fr'))
      if (v) u.voice = v
      speechSynthesis.speak(u)
    } catch { /* no voice */ }
  }
  if (!audio || !navigator.onLine) return speak()
  player ??= new Audio()
  player.onerror = speak
  player.src = audio
  player.play().catch(speak)
}

// Every translation the dictionary knows for a card's French word, all meanings together,
// so a right answer that isn't the one written on the card still counts
export async function translationsOf(fr: string): Promise<string[]> {
  const bare = fr.toLowerCase().replace(/’/g, "'").replace(/^(le |la |les |l'|un |une |des |se |s')/, '').trim()
  try {
    const hits = await lookup(bare)
    return hits.filter(h => !h.form).flatMap(h => h.lemma.m.flatMap(m => [...m.pt, ...m.en]))
  } catch { return [] }
}

// Several words pressed together ("fait mine de"): try the phrase as written, then without a
// trailing little word ("faire mine de" -> "faire mine"), then with its first word back to the
// infinitive ("fait mine" -> "faire mine")
const TAIL = /\s+(de|d'|du|des|à|au|aux|en|que|qu'|le|la|les|l')$/
export async function lookupPhrase(phrase: string): Promise<Hit[]> {
  const clean = phrase.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').replace(/' /g, "'").trim()
  const tries = (p: string) => { const out = [p]; let q = p; while (TAIL.test(q)) { q = q.replace(TAIL, ''); out.push(q) } return out }
  const firsts = async (p: string) => {
    const [first, ...rest] = p.split(' ')
    if (!rest.length) return []
    const lemmas = [...new Set((await lookup(first)).filter(h => h.form && h.lemma.p.startsWith('v')).map(h => h.lemma.w))]
    return lemmas.map(l => `${l} ${rest.join(' ')}`)
  }
  const candidates = [...tries(clean), ...(await firsts(clean)).flatMap(tries)]
  for (const c of candidates) {
    if (!c.includes(' ')) continue // a phrase stays a phrase: no falling back to one of its words
    const hits = (await lookup(c)).filter(h => !h.form)
    if (hits.length) return hits
  }
  return []
}

// True when the dictionary lists `fr` among the French words for this Portuguese/English answer
export async function meansWord(answer: string, fr: string): Promise<boolean> {
  const bare = fold(fr.replace(/’/g, "'").replace(/^(le |la |les |l'|un |une |des |se |s')/i, ''))
  try { return (await reverse(answer)).some(h => fold(h.lemma.w) === bare) } catch { return false }
}
