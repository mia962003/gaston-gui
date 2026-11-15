import Dexie, { type Table } from 'dexie'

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
  source: 'hand' | 'pack' | 'lire' | 'jour'
  createdAt: number
  due: number           // when the card is next due (ms); new cards get 0 so they're due right away
  srs?: unknown         // scheduler state, filled in by the review screens
}

export interface Pack {
  id: string
  name: string
  kind: 'gaston' | 'mine'   // added from Gaston's packs, or made by him
  createdAt: number
}

export interface Day {
  date: string          // YYYY-MM-DD, local time
  reviewed: number
  done: boolean         // finished the day's review
}

export interface Settings {
  onboarded: boolean
  level: Level
  themes: string[]
  minutes: 5 | 10 | 20
  reminder: { on: boolean; time: string }
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false, level: 'A2', themes: [], minutes: 10, reminder: { on: true, time: '20:00' },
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
  return { ...DEFAULT_SETTINGS, ...(row?.value as Partial<Settings> | undefined) }
}

export async function saveSettings(patch: Partial<Settings>) {
  const cur = await getSettings()
  await db.kv.put({ key: 'settings', value: { ...cur, ...patch } })
}

// Ask the browser not to clear our data when the phone is low on space.
export function keepDataSafe() {
  try { navigator.storage?.persist?.() } catch { /* not supported */ }
}
