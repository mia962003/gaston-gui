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

// Portuguese or English -> French ("gato" -> chat)
async function reverse(q: string): Promise<Hit[]> {
  const k = fold(q).replace(/^(to|the|a|an|o|os|as|um|uma) /, '')
  const sh = shardOf(k)
  if (!cache.has('r/' + sh)) cache.set('r/' + sh, fetch(`/dict/r/${sh}.json`).then(r => (r.ok ? r.json() : {})).catch(() => { cache.delete('r/' + sh); return {} }))
  const keys: string[] = (await cache.get('r/' + sh)!)[k] ?? []
  return (await Promise.all(keys.map(lookup))).flat()
}

// How common each word is (rank 1 = most common), from scripts/dict/freq.py
let freqP: Promise<Record<string, number>> | null = null
const freq = () => (freqP ??= fetch('/dict/freq.json').then(r => (r.ok ? r.json() : {}) as Promise<Record<string, number>>).catch(() => { freqP = null; return {} as Record<string, number> }))

// Edit distance where swapping two neighbouring letters counts as one typo; gives up past `max`
export function typos(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const c = [i]
    let low = i
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1)
      c[j] = v; low = Math.min(low, v)
    }
    if (low > max) return max + 1
    p2 = p; p = c
  }
  return p[b.length]
}

// Search box, at most `limit` words, likeliest first:
// - words starting with what's typed, most common first;
// - the exact word: a small lift for 1–3 letters (still placed by how common it is), first from 5 letters,
//   and always in the list (at the end if nothing else puts it there);
// - a conjugated or plural form typed in full ("mange" -> manger);
// - typos from 4 letters (1 typo; 2 from 5 letters), common words only, after real matches;
// - Portuguese or English ("gato" -> chat), behind French matches.
// `guess` is true when only typos were found ("Tu voulais dire…").
export async function search(q: string, limit = 10): Promise<{ hits: Hit[]; guess: boolean }> {
  const [k] = keysFor(q).slice(-1)
  const fk = fold(k)
  if (!fk) return { hits: [], guess: false }
  const ranks = await freq()
  const n = fk.length
  const rankOf = (l: Lemma) => ranks[l.w.toLowerCase()]
  const base = (l: Lemma) => Math.log(rankOf(l) ?? 80000 + l.w.length * 1000)
  const lift = n <= 3 ? .6 : n === 4 ? 1.6 : 3
  const best = new Map<string, { hit: Hit; cost: number; real: boolean; exact?: boolean }>()
  const add = (hit: Hit, cost: number, real: boolean, exact = false) => {
    const id = hit.lemma.w + '|' + hit.lemma.p
    const had = best.get(id)
    if (!had || cost < had.cost) best.set(id, { hit, cost, real: real || !!had?.real, exact: exact || had?.exact })
  }

  // exact word, or one of its forms
  for (const h of await lookup(q)) add(h, base(h.lemma) - lift + (h.form ? .3 : 0), true, !h.form)
  // words starting with what's typed (its shard holds every key with the same first two letters)
  const lemmasOf = async (shard: string) => Object.entries(await load(shard))
    .flatMap(([key, es]) => es.filter(e => !isForm(e)).map(e => ({ key: fold(key), l: e as Lemma })))
  const own = n >= 2 ? await lemmasOf(shardOf(k)) : []
  // (names of people and places only when typed in full)
  for (const { key, l } of own) if (key.startsWith(fk) && key !== fk && l.p !== 'n. pr.') add({ lemma: l }, base(l), true)
  // Portuguese or English
  if (n >= 3) for (const h of await reverse(q)) add(h, base(h.lemma) + 2.5, true)

  // typos, among common words; the first two letters can be the typo too ("mnager" -> manger)
  const realCount = best.size
  if (n >= 4) {
    const max = n === 4 ? 1 : 2
    const shards = [...new Set([shardOf(k), shardOf(fk[1] + fk[0] + fk.slice(2)), shardOf(fk[0] + fk.slice(2))])]
    for (const sh of shards) {
      for (const { key, l } of sh === shardOf(k) ? own : await lemmasOf(sh)) {
        const r = rankOf(l)
        if (!r || key.startsWith(fk) || l.p === 'n. pr.') continue
        const whole = typos(fk, key, max)
        const start = key.length > n ? typos(fk, key.slice(0, n), max) : max + 1
        const e = Math.min(whole, start)
        if (e < 1 || e > max || (e === 2 && key[0] !== fk[0])) continue
        add({ lemma: l }, Math.log(r) + 3 * e + .4 * Math.abs(key.length - n) - (whole === e ? 1 : 0) + (realCount >= 3 ? 4 : 0), false)
      }
    }
  }

  const ordered = [...best.values()].sort((a, b) => a.cost - b.cost)
  const hits = ordered.slice(0, limit)
  const exact = ordered.find(x => x.exact)
  if (exact && !hits.includes(exact)) hits.splice(limit - 1, 1, exact)
  return { hits: hits.map(x => x.hit), guess: hits.length > 0 && hits.every(x => !x.real) }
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
