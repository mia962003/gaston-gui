import Dexie, { type Table } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'

// Everything Guilherme saves lives on his phone, in the browser's IndexedDB.
// Backups (Profil > Sauvegarder) export these tables to a file.

export type Level = 'A1' | 'A2' | 'B1' | 'B2+'

export interface Word {
  id?: number
  fr: string            // as shown on the card: "la glace", "se débrouiller"
  pos: string           // "n.f.", "v.", "adj."...
  pt: string
  en: string
  example?: string
  packId?: string | null
  source: 'hand' | 'pack' | 'lire' | 'jour' | 'demo'  // demo: example words shown during the guide
  createdAt: number
  due: number           // when the card is next due (ms); new cards get 0 so they're due right away
  srs?: unknown         // scheduler state, filled in by the review screens
}

export interface Pack {
  id: string
  name: string              // 16 characters at most
  kind: 'gaston' | 'mine'   // added from Gaston's packs, or made by him
  icon: string              // see ui/packIcons.tsx
  tone: string
  createdAt: number
}

// Every new install starts with these four packs, empty
const STARTER_PACKS: Omit<Pack, 'createdAt'>[] = [
  { id: 'verbes', name: 'Verbes', kind: 'mine', icon: 'zap', tone: 'purple' },
  { id: 'adjectifs', name: 'Adjectifs', kind: 'mine', icon: 'sparkle', tone: 'amber' },
  { id: 'adverbes', name: 'Adverbes', kind: 'mine', icon: 'gauge', tone: 'teal' },
  { id: 'expressions', name: 'Expressions', kind: 'mine', icon: 'quote', tone: 'blue' },
]

// Which starter pack a new word goes to by default, from its type
export function defaultPackFor(pos: string): string | null {
  const p = pos.trim()
  if (p.startsWith('v')) return 'verbes'
  if (p.startsWith('adj')) return 'adjectifs'
  if (p.startsWith('adv')) return 'adverbes'
  if (p.startsWith('expr') || p.startsWith('loc')) return 'expressions'
  return null
}

export async function ensureStarterPacks() {
  if (await db.kv.get('starterPacks')) return
  const now = Date.now()
  await db.transaction('rw', db.packs, db.kv, async () => {
    for (const [i, p] of STARTER_PACKS.entries()) if (!(await db.packs.get(p.id))) await db.packs.add({ ...p, createdAt: now + i })
    await db.kv.put({ key: 'starterPacks', value: true })
  })
}

// Accent- and case-insensitive key used for search and duplicates: "Élan" -> "elan"
export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
// "la boulangerie" and "boulangerie" count as the same word
export const wordKey = (fr: string) => norm(fr).replace(/^(le |la |les |l'|l’|un |une |des |se |s'|s’)/, '')

export interface Day {
  date: string          // YYYY-MM-DD, local time
  reviewed: number
  done: boolean         // finished the day's review
  newSeen?: number      // new words introduced that day
  demo?: boolean        // example day shown during the guide
}

// Gaston packs (themes and the big lists) he has already added
export async function addedGastonPacks(): Promise<string[]> {
  return ((await db.kv.get('gastonAdded'))?.value as string[] | undefined) ?? []
}

export interface Settings {
  onboarded: boolean
  level: Level
  themes: string[]
  minutes: number                   // the number of new words a day (3, 5, 8 or 10)
  reminder: { on: boolean; time: string }
  translations: 'both' | 'pt' | 'en'
  reviewMode: 'flip' | 'write' | 'mix' // turn the card over, type the answer, or mix: flip new words, write the ones he already knows
  direction: 'from-fr' | 'to-fr' | 'mix' // French -> translation, translation -> French, or mix: new words in French first, then either way at random
  tolerateTypos: boolean
  rhythm: 'normal' | 'intensive'
  maxReviews?: number | null       // all cards in a day, new words included; null/absent: the recommended amount (see reviewLimit)
  paceV2?: boolean                 // Nov 29: pace reset to 5 new words / 50 cards a day
}

// Like Anki: allow about 10 reviews for each new word a day, so reviews don't pile up
export const recommendedReviews = (s: Pick<Settings, 'minutes'>) => s.minutes * 10
export const reviewLimit = (s: Settings) => s.maxReviews ?? recommendedReviews(s)

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false, level: 'A2', themes: [], minutes: 5, reminder: { on: false, time: '20:00' },
  translations: 'both', reviewMode: 'flip', direction: 'from-fr', tolerateTypos: true, rhythm: 'normal',
}

class GastonDB extends Dexie {
  words!: Table<Word, number>
  packs!: Table<Pack, string>
  days!: Table<Day, string>
  kv!: Table<{ key: string; value: unknown }, string>
  constructor() {
    super('gaston')
    this.version(1).stores({
      words: '++id, fr, packId, due, createdAt',
      packs: 'id, kind, createdAt',
      days: 'date',
      kv: 'key',
    })
  }
}

export const db = new GastonDB()

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings')
  const s = { ...DEFAULT_SETTINGS, ...(row?.value as Partial<Settings> | undefined) }
  return s
}

// "PT + EN", "Portugais" or "Anglais", following the Traductions setting
export const translationLabel = (t: Settings['translations'], short = false) =>
  t === 'pt' ? (short ? 'PT' : 'Portugais') : t === 'en' ? (short ? 'EN' : 'Anglais') : 'PT + EN'

export function useSettings(): Settings | undefined {
  return useLiveQuery(getSettings, [])
}

export async function saveSettings(patch: Partial<Settings>) {
  const cur = await getSettings()
  await db.kv.put({ key: 'settings', value: { ...cur, ...patch } })
}

// One time (Nov 29): 40 cards a day felt like too much, so the pace becomes 5 new words and 50 cards a day.
export async function migratePace() {
  const raw = (await db.kv.get('settings'))?.value as Partial<Settings> | undefined
  if (raw?.paceV2) return
  await saveSettings({ minutes: 5, maxReviews: null, paceV2: true })
}

// Ask the browser not to clear our data when the phone is low on space.
export function keepDataSafe() {
  try { navigator.storage?.persist?.() } catch { /* not supported */ }
}
