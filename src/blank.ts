// Reverse cards (Portuguese/English -> French): the example would give the answer away,
// so the card's word is replaced by a blank: "Je ne parle pas parfaitement, mais je me ____."
// Returns null when the word can't be found in the sentence (then the card shows no sentence).

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/’/g, "'")
const LITTLE = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'se', 's', 'me', 'm', 'te', 't', 'de', 'd', 'du', 'a', 'au', 'aux', 'en', 'y'])

// the most common irregular verbs, in the forms an everyday sentence uses
const IRREGULAR: Record<string, string[]> = {
  etre: ['suis', 'es', 'est', 'sommes', 'etes', 'sont', 'ete', 'etais', 'etait', 'etions', 'etiez', 'etaient', 'serai', 'sera', 'serons', 'seront', 'serais', 'serait', 'sois', 'soit', 'soyons', 'soient'],
  avoir: ['ai', 'as', 'a', 'avons', 'avez', 'ont', 'eu', 'avais', 'avait', 'avions', 'aviez', 'avaient', 'aurai', 'aura', 'aurons', 'auront', 'aurais', 'aurait', 'aie', 'ait'],
  aller: ['vais', 'vas', 'va', 'allons', 'allez', 'vont', 'alle', 'allee', 'alles', 'allais', 'allait', 'irai', 'ira', 'irons', 'iront', 'irais', 'irait', 'aille'],
  faire: ['fais', 'fait', 'faisons', 'faites', 'font', 'faisais', 'faisait', 'ferai', 'fera', 'ferons', 'feront', 'ferais', 'ferait', 'fasse'],
  dire: ['dis', 'dit', 'disons', 'dites', 'disent', 'disais', 'disait', 'dirai', 'dira'],
  voir: ['vois', 'voit', 'voyons', 'voyez', 'voient', 'vu', 'vue', 'voyais', 'voyait', 'verrai', 'verra'],
  pouvoir: ['peux', 'peut', 'pouvons', 'pouvez', 'peuvent', 'pu', 'pouvais', 'pouvait', 'pourrai', 'pourra', 'pourrais', 'pourrait', 'puisse'],
  vouloir: ['veux', 'veut', 'voulons', 'voulez', 'veulent', 'voulu', 'voulais', 'voulait', 'voudrais', 'voudrait', 'voudrai', 'veuille'],
  venir: ['viens', 'vient', 'venons', 'venez', 'viennent', 'venu', 'venue', 'venais', 'venait', 'viendrai', 'viendra', 'vienne'],
  prendre: ['prends', 'prend', 'prenons', 'prenez', 'prennent', 'pris', 'prise', 'prenais', 'prenait', 'prendrai', 'prendra'],
  mettre: ['mets', 'met', 'mettons', 'mettez', 'mettent', 'mis', 'mise', 'mettais', 'mettait'],
  savoir: ['sais', 'sait', 'savons', 'savez', 'savent', 'su', 'savais', 'savait', 'saurai', 'saura', 'sache'],
  devoir: ['dois', 'doit', 'devons', 'devez', 'doivent', 'du', 'devais', 'devait', 'devrai', 'devra', 'devrais', 'devrait'],
  falloir: ['faut', 'fallu', 'fallait', 'faudra', 'faudrait', 'faille'],
  boire: ['bois', 'boit', 'buvons', 'buvez', 'boivent', 'bu'],
  ecrire: ['ecris', 'ecrit', 'ecrivons', 'ecrivez', 'ecrivent'],
  lire: ['lis', 'lit', 'lisons', 'lisez', 'lisent', 'lu'],
  vivre: ['vis', 'vit', 'vivons', 'vivez', 'vivent', 'vecu'],
  naitre: ['nait', 'ne', 'nee'],
  mourir: ['meurs', 'meurt', 'mourons', 'mourez', 'meurent', 'mort', 'morte'],
  connaitre: ['connais', 'connait', 'connaissons', 'connaissez', 'connaissent', 'connu'],
  courir: ['cours', 'court', 'courons', 'courez', 'courent', 'couru'],
  ouvrir: ['ouvre', 'ouvres', 'ouvrons', 'ouvrez', 'ouvrent', 'ouvert', 'ouverte'],
  offrir: ['offre', 'offres', 'offrons', 'offrez', 'offrent', 'offert'],
  dormir: ['dors', 'dort', 'dormons', 'dormez', 'dorment', 'dormi'],
  sortir: ['sors', 'sort', 'sortons', 'sortez', 'sortent', 'sorti', 'sortie'],
  partir: ['pars', 'part', 'partons', 'partez', 'partent', 'parti', 'partie'],
  sentir: ['sens', 'sent', 'sentons', 'sentez', 'sentent', 'senti'],
  tenir: ['tiens', 'tient', 'tenons', 'tenez', 'tiennent', 'tenu'],
  croire: ['crois', 'croit', 'croyons', 'croyez', 'croient', 'cru'],
  recevoir: ['recois', 'recoit', 'recevons', 'recevez', 'recoivent', 'recu', 'recue'],
  plaire: ['plais', 'plait', 'plu'],
  rire: ['ris', 'rit', 'rions', 'riez', 'rient', 'ri'],
}

function matches(tok: string, word: string): boolean {
  const t = fold(tok), w = fold(word)
  if (t === w || [w + 's', w + 'e', w + 'es', w + 'x', w + 'aux'].includes(t)) return true
  if (IRREGULAR[w]?.includes(t)) return true
  // regular verbs: same stem, any ending ("débrouiller" -> "débrouille", "rater" -> "raté")
  const verb = /(er|ir|re|oir)$/.exec(w)
  if (verb && w.length > 4) {
    const stem = w.slice(0, -verb[1].length)
    if (stem.length >= 3 && t.startsWith(stem) && t.length <= stem.length + 6) return true
  }
  // adjectives and nouns: -eux/-euse, -if/-ive, -al/-aux...
  if (w.length > 4 && t.length >= w.length - 2 && t.startsWith(w.slice(0, -2))) return true
  return false
}

export type Blanked = (string | { blank: true })[]

export function blankOut(sentence: string, fr: string): Blanked | null {
  const words = fold(fr).replace(/[()]/g, ' ').split(/[\s']+/).filter(w => w && !LITTLE.has(w))
  if (!words.length) return null
  // split into words and the rest (spaces, punctuation), keeping elided bits like "m’" or "l’" apart
  const parts = sentence.split(/([A-Za-zÀ-ÖØ-öø-ÿœŒæÆç-]+)/)
  let hit = false
  const out: Blanked = []
  for (const p of parts) {
    if (p && /[A-Za-zÀ-ÿ]/.test(p) && words.some(w => matches(p, w))) {
      hit = true
      const last = out[out.length - 1], prev = out[out.length - 2]
      // "fait mine" -> one blank, not two
      if (typeof last === 'string' && /^\s+$/.test(last) && prev && typeof prev === 'object') { out.pop(); continue }
      out.push({ blank: true })
    } else if (p) out.push(p)
  }
  if (!hit) return null
  // an expression ("avoir la flemme", "fruits de mer"): one blank across the little words in between
  const merged: Blanked = []
  for (let k = 0; k < out.length; k++) {
    const p = out[k]
    if (typeof p === 'object' && merged.length) {
      let j = merged.length - 1
      while (j >= 0 && typeof merged[j] === 'string' && (/^\s+$/.test(merged[j] as string) || LITTLE.has(fold(merged[j] as string)))) j--
      if (j >= 0 && typeof merged[j] === 'object' && j < merged.length - 1) { merged.length = j + 1; continue }
    }
    merged.push(p)
  }
  return merged
}
