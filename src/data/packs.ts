import raw from './packs.json'
import { dayKey } from '../dates'

export interface PackWord { fr: string; pos: string; pt: string; en: string }
export interface GastonPack { id: string; name: string; description: string; words: PackWord[] }

// Gaston's packs, built from Packs-de-Gaston.xlsx (one tab per pack)
export const PACKS = raw as GastonPack[]

const ALL = PACKS.flatMap(p => p.words)

// Same word all day, a new one each day
export function wordOfTheDay(d = new Date()): PackWord {
  let h = 0
  for (const c of dayKey(d)) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return ALL[h % ALL.length]
}
