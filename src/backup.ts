import { db, type Day, type Pack, type Word } from './db'
import { dayKey } from './dates'

// A backup is one JSON file with everything: words (with their review progress), packs, days, settings.
export interface Backup { app: 'gaston'; version: 1; savedAt: string; words: Word[]; packs: Pack[]; days: Day[]; kv: { key: string; value: unknown }[] }

export async function makeBackup(): Promise<Backup> {
  const [words, packs, days, kv] = await Promise.all([db.words.toArray(), db.packs.toArray(), db.days.toArray(), db.kv.toArray()])
  return { app: 'gaston', version: 1, savedAt: new Date().toISOString(), words: words.filter(w => w.source !== 'demo'), packs, days: days.filter(d => !d.demo), kv }
}

// On the iPhone this opens the share sheet, so he can choose "Enregistrer dans Fichiers" (iCloud Drive).
// Elsewhere it downloads the file. Returns false if he cancelled.
export async function saveBackup(): Promise<boolean> {
  const data = JSON.stringify(await makeBackup())
  const name = `gaston-sauvegarde-${dayKey()}.json`
  const file = new File([data], name, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Sauvegarde Gaston' }) }
    catch (e) { if ((e as Error).name === 'AbortError') return false; throw e }
  } else {
    const url = URL.createObjectURL(file)
    const a = Object.assign(document.createElement('a'), { href: url, download: name })
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  await db.kv.put({ key: 'lastBackup', value: Date.now() })
  return true
}

export async function readBackup(file: File): Promise<Backup | null> {
  try {
    const b = JSON.parse(await file.text()) as Backup
    if (b?.app !== 'gaston' || !Array.isArray(b.words) || !Array.isArray(b.packs)) return null
    return b
  } catch { return null }
}

// Replaces everything on this phone with the backup
export async function restoreBackup(b: Backup) {
  await db.transaction('rw', db.words, db.packs, db.days, db.kv, async () => {
    await Promise.all([db.words.clear(), db.packs.clear(), db.days.clear(), db.kv.clear()])
    await db.words.bulkAdd(b.words)
    await db.packs.bulkAdd(b.packs)
    await db.days.bulkAdd(b.days ?? [])
    await db.kv.bulkPut(b.kv ?? [])
  })
}
