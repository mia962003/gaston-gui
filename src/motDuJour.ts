import { useEffect, useState } from 'react'
import list from './data/motsDuJour.json'
import { PACKS, type PackWord } from './data/packs'
import { db, wordKey } from './db'
import { dayKey } from './dates'

// The word of the day comes from its own list of less common (but current) words and expressions,
// none of which are in Gaston's packs. It skips anything he already has and anything already shown,
// and stays the same all day, even once he adds it.
export type MotDuJour = PackWord & { example?: string }
const WORDS = list as MotDuJour[]
const IN_PACKS = new Set(PACKS.flatMap(p => p.words.map(w => wordKey(w.fr))))

// bump when the list changes, so today's word is picked again from the new list
const LIST = 2
type Saved = { date: string; word: MotDuJour; shown: string[]; list?: number }
let memo: Saved | null = null

export async function wordOfTheDay(): Promise<MotDuJour> {
  const date = dayKey()
  if (memo?.date === date) return memo.word
  const saved = (await db.kv.get('motDuJour'))?.value as Saved | undefined
  if (saved?.date === date && saved.list === LIST) { memo = saved; return saved.word }
  const mine = new Set((await db.words.toArray()).map(w => wordKey(w.fr)))
  const shown = new Set(saved?.list === LIST ? saved.shown : [])
  const free = WORDS.filter(w => !IN_PACKS.has(wordKey(w.fr)) && !mine.has(wordKey(w.fr)))
  const fresh = free.filter(w => !shown.has(wordKey(w.fr)))
  const pool = fresh.length ? fresh : free.length ? free : WORDS // all seen: start the list again
  let h = 0
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const word = pool[h % pool.length]
  memo = { date, word, shown: [...(fresh.length ? shown : []), wordKey(word.fr)], list: LIST }
  await db.kv.put({ key: 'motDuJour', value: memo })
  return word
}

export function useWordOfTheDay() {
  const [w, setW] = useState<MotDuJour | null>(memo?.date === dayKey() ? memo.word : null)
  useEffect(() => { wordOfTheDay().then(setW) }, [])
  return w
}
