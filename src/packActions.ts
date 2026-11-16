import { db, addedGastonPacks, wordKey, type Pack } from './db'
import { BOOSTS, gastonPack, lookOf } from './data/packs'

const STARTER: Record<string, Omit<Pack, 'createdAt' | 'kind'>> = {
  verbes: { id: 'verbes', name: 'Verbes', icon: 'zap', tone: 'purple' },
  adjectifs: { id: 'adjectifs', name: 'Adjectifs', icon: 'sparkle', tone: 'amber' },
  adverbes: { id: 'adverbes', name: 'Adverbes', icon: 'gauge', tone: 'teal' },
}

// Adds a Gaston pack. Theme packs become a pack of their own; the big lists go into his starter pack.
// Words he already has are left where they are. Returns how many words were added.
export async function addGastonPack(id: string): Promise<number> {
  const gp = gastonPack(id)
  if (!gp) return 0
  const boost = BOOSTS.find(b => b.id === id)
  return db.transaction('rw', db.words, db.packs, db.kv, async () => {
    const targetId = boost ? boost.into : gp.id
    if (!(await db.packs.get(targetId))) {
      const [icon, tone] = lookOf(gp.id)
      await db.packs.add(boost
        ? { ...STARTER[boost.into], kind: 'mine', createdAt: Date.now() }
        : { id: gp.id, name: gp.name, kind: 'gaston', icon, tone, createdAt: Date.now() })
    }
    const have = new Set((await db.words.toArray()).map(w => wordKey(w.fr)))
    const now = Date.now()
    const fresh = gp.words.filter(w => !have.has(wordKey(w.fr)))
    // keep the list's order: the most useful words come first
    await db.words.bulkAdd(fresh.map((w, i) => ({ ...w, packId: targetId, source: 'pack' as const, createdAt: now - i, due: 0 })))
    const added = await addedGastonPacks()
    if (!added.includes(id)) await db.kv.put({ key: 'gastonAdded', value: [...added, id] })
    return fresh.length
  })
}

export async function moveWords(ids: number[], packId: string | null) {
  await db.words.where('id').anyOf(ids).modify({ packId })
}

// Deleting a pack keeps its words in Mes mots, without a pack
export async function deletePack(id: string) {
  await db.transaction('rw', db.words, db.packs, db.kv, async () => {
    await db.words.where('packId').equals(id).modify({ packId: null })
    await db.packs.delete(id)
    const added = await addedGastonPacks()
    // forget the Gaston packs that had filled it, so they can be added again
    const gone = new Set([id, ...BOOSTS.filter(b => b.into === id).map(b => b.id)])
    await db.kv.put({ key: 'gastonAdded', value: added.filter(x => !gone.has(x)) })
  })
}

// Takes a Gaston pack back out. A theme pack is deleted with the words it brought;
// a big list (300 verbes...) removes its words from his starter pack. Words he added himself stay.
export async function removeGastonPack(id: string) {
  const gp = gastonPack(id)
  if (!gp) return
  const boost = BOOSTS.find(b => b.id === id)
  const target = boost ? boost.into : gp.id
  const listed = new Set(gp.words.map(w => wordKey(w.fr)))
  await db.transaction('rw', db.words, db.packs, db.kv, async () => {
    const ws = await db.words.where('packId').equals(target).toArray()
    await db.words.bulkDelete(ws.filter(w => w.source === 'pack' && listed.has(wordKey(w.fr))).map(w => w.id!))
    if (!boost) {
      await db.words.where('packId').equals(target).modify({ packId: null })
      await db.packs.delete(target)
    }
    const added = await addedGastonPacks()
    await db.kv.put({ key: 'gastonAdded', value: added.filter(x => x !== id) })
  })
}
