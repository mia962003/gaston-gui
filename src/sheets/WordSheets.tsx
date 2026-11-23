import { useState, type ReactNode } from 'react'
import { exampleFor } from '../examples'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown, CircleAlert, CircleDashed, Folder, Pencil, Plus, Trash2 } from 'lucide-react'
import { db, defaultPackFor, wordKey, type Pack, type Word } from '../db'
import { SheetFrame, useNav } from '../nav'
import { Btn, Lang, Pos, RadioDot, SpeakBtn, Translations } from '../ui/kit'
import { PackIcon, type Tone } from '../ui/packIcons'
import { Tag } from '../ui/Tag'

const MAX_PACK_NAME = 16

export function usePacksWithCounts() {
  return useLiveQuery(async () => {
    const [packs, words] = await Promise.all([db.packs.orderBy('createdAt').toArray(), db.words.toArray()])
    const now = Date.now()
    return packs.map(p => {
      const ws = words.filter(w => w.packId === p.id)
      return { ...p, count: ws.length, due: ws.filter(w => w.srs && w.due <= now).length }
    })
  }, [], [] as (Pack & { count: number; due: number })[])
}

export const motsLabel = (n: number) => `${n} mot${n > 1 ? 's' : ''}`

/* ---------- Fiche mot ---------- */

export function FicheMot({ id }: { id: number }) {
  const nav = useNav()
  const w = useLiveQuery(() => db.words.get(id), [id])
  const pack = useLiveQuery(() => (w?.packId ? db.packs.get(w.packId) : undefined), [w?.packId])
  if (!w) return null
  return (
    <SheetFrame footer={
      <div style={{ display: 'flex', gap: 12 }}>
        <Btn kind="secondary" icon={Pencil} style={{ flex: 1 }} onClick={() => nav.openSheet(<WordForm word={w} />)}>Modifier</Btn>
        <Btn kind="danger" icon={Trash2} style={{ width: 'auto', flex: 'none', padding: '0 22px' }} onClick={() => nav.openSheet(<DeleteWord word={w} />)}>Supprimer</Btn>
      </div>
    }>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="title" style={{ fontSize: 26, lineHeight: 1.2 }}>{w.fr}</div><SpeakBtn text={w.fr} />
      </div>
      {w.pos && <div style={{ marginTop: 2 }}><Pos size={16}>{w.pos}</Pos></div>}
      {(!w.srs || pack) && (
        <div style={{ display: 'flex', gap: 6, margin: '12px 0 0' }}>
          {!w.srs && <Tag kind="new">Nouveau</Tag>}
          {pack && <Tag>{pack.name}</Tag>}
        </div>
      )}
      <div style={{ marginTop: 20 }}><Translations pt={w.pt} en={w.en} size={20} /></div>
      {w.example && <div style={{ marginTop: 20, background: 'var(--bg)', borderRadius: 14, padding: '10px 14px', fontSize: 15, color: 'var(--ink2)' }}>{w.example}</div>}
    </SheetFrame>
  )
}

/* ---------- Supprimer ---------- */

function DeleteWord({ word }: { word: Word }) {
  const nav = useNav()
  const del = async () => {
    await db.words.delete(word.id!)
    nav.closeSheet()
    nav.toast('Le mot a été supprimé.')
  }
  return (
    <SheetFrame footer={<><Btn kind="danger" onClick={del}>Supprimer</Btn><Btn kind="secondary" style={{ marginTop: 12 }} onClick={() => nav.openSheet(<FicheMot id={word.id!} />)}>Annuler</Btn></>}>
      <div style={{ textAlign: 'center' }}>
        <span style={{ width: 64, height: 64, borderRadius: 999, background: 'var(--red-bg)', color: 'var(--red)', display: 'inline-grid', placeItems: 'center' }}><Trash2 size={28} /></span>
        <h2 className="title" style={{ fontSize: 20, lineHeight: 1.2, marginTop: 16 }}>Supprimer le mot <span style={{ whiteSpace: 'nowrap' }}>«&nbsp;{word.fr}&nbsp;»&nbsp;?</span></h2>
        <p className="ink2" style={{ marginTop: 8 }}>Les progrès de révision liés à ce mot seront perdus. Tu devras ajouter le mot à nouveau.</p>
      </div>
    </SheetFrame>
  )
}

/* ---------- Ajouter à la main / Modifier ---------- */

function Field({ label, value, onChange, placeholder, lang, optional, error, children, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; lang?: 'PT' | 'EN'; optional?: boolean; error?: boolean; children?: ReactNode; autoFocus?: boolean
}) {
  return (
    <label style={{ display: 'block', marginTop: 18 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {lang && <Lang l={lang} />}<b style={{ fontWeight: 600, fontSize: 15 }}>{label}</b>
        {optional && <span style={{ fontSize: 13, color: 'var(--muted)' }}>facultatif</span>}
      </span>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus}
        autoCapitalize="none" autoComplete="off" spellCheck={false}
        style={{ display: 'block', width: '100%', marginTop: 8, height: 48, borderRadius: 14, background: error ? '#fff' : 'var(--t50)', padding: '0 14px', fontSize: 16, outline: 'none',
          boxShadow: error ? '0 0 0 2px var(--red)' : undefined }} />
      {children}
    </label>
  )
}

function PackSelect({ packId, onOpen, optional }: { packId: string | null; onOpen: () => void; optional?: boolean }) {
  const pack = useLiveQuery(() => (packId ? db.packs.get(packId) : undefined), [packId])
  return (
    <div style={{ marginTop: 18 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <b style={{ fontWeight: 600, fontSize: 15 }}>Pack</b>{optional && <span style={{ fontSize: 13, color: 'var(--muted)' }}>facultatif</span>}
      </span>
      <button type="button" onClick={onOpen} style={{ width: '100%', marginTop: 8, height: 48, borderRadius: 14, background: 'var(--t50)', padding: '0 14px', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}>
        <Folder size={18} color="var(--navy)" /><span style={{ flex: 1, fontWeight: 500, color: pack ? 'var(--ink)' : 'var(--muted)' }}>{pack?.name ?? 'Aucun pack'}</span><ChevronDown size={18} color="var(--muted)" />
      </button>
    </div>
  )
}

export function Err({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 8 }}>
      <p style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 500, color: 'var(--red)' }}><CircleAlert size={16} />{children}</p>
      {action}
    </div>
  )
}

// onDone: where to go after saving an edit (the word's sheet by default; the review just closes it)
export function WordForm({ word, initial, onDone }: { word?: Word; initial?: Partial<Word>; onDone?: () => void }) {
  const nav = useNav()
  const editing = !!word
  const [fr, setFr] = useState(word?.fr ?? initial?.fr ?? '')
  const [pt, setPt] = useState(word?.pt ?? initial?.pt ?? '')
  const [en, setEn] = useState(word?.en ?? initial?.en ?? '')
  const [example, setExample] = useState(word?.example ?? '')
  const [packId, setPackId] = useState<string | null>(word ? word.packId ?? null : initial?.packId ?? null)
  const [packTouched, setPackTouched] = useState(editing)
  const [view, setView] = useState<'form' | 'pack'>('form')

  const dup = useLiveQuery(async () => {
    const k = wordKey(fr)
    if (!k) return undefined
    return (await db.words.toArray()).find(w => w.id !== word?.id && wordKey(w.fr) === k)
  }, [fr, word?.id])

  if (view === 'pack') {
    return <ChoosePack title={fr.trim() ? `Choisir un pack pour «\u00a0${fr.trim()}\u00a0»` : undefined} selected={packId} onBack={() => setView('form')} onPick={id => { setPackId(id); setPackTouched(true); setView('form') }} />
  }

  // a translation in at least one language; checked when he taps the button
  const [missing, setMissing] = useState(false)
  const ready = fr.trim() && !dup
  const save = async () => {
    if (!ready) return
    if (!pt.trim() && !en.trim()) { setMissing(true); return }
    // no sentence typed: Gaston finds one (his own lists, then the dictionary)
    const data = { fr: fr.trim(), pt: pt.trim(), en: en.trim(), example: example.trim() || (editing && word?.example ? undefined : await exampleFor(fr.trim())) || undefined, packId }
    if (editing) {
      await db.words.update(word!.id!, data)
      if (onDone) onDone(); else nav.openSheet(<FicheMot id={word!.id!} />)
      nav.toast('Tes modifications sont enregistrées.')
    } else {
      await db.words.add({ ...data, pos: initial?.pos ?? '', source: 'hand', createdAt: Date.now(), due: 0 })
      nav.closeSheet()
      nav.toast('Ce mot a été ajouté à tes cartes.')
    }
  }
  // a typed word like "se réveiller" suggests the Verbes pack until a pack is picked by hand
  const onFr = (v: string) => {
    setFr(v)
    if (!packTouched && !initial?.packId) setPackId(defaultPackFor(/^(se |s'|s’)/i.test(v.trim()) ? 'v.' : ''))
  }

  return (
    <SheetFrame title={editing ? 'Modifier le mot' : 'Ajouter à la main'}
      footer={<Btn kind={ready ? 'primary' : 'disabled'} icon={editing ? undefined : Plus} onClick={save}>{editing ? 'Enregistrer' : 'Ajouter à mes cartes'}</Btn>}>
      <div style={{ marginTop: -10 }}>
        <Field label="Mot ou expression" value={fr} onChange={onFr} placeholder="la grasse matinée" error={!!dup}>
          {dup && <Err action={<button type="button" onClick={() => nav.openSheet(<FicheMot id={dup.id!} />)} style={{ fontSize: 14, fontWeight: 600, color: 'var(--navy)', flex: 'none' }}>Voir le mot</button>}>Ce mot est déjà dans tes cartes.</Err>}
        </Field>
        <Field label="Portugais" lang="PT" value={pt} onChange={v => { setPt(v); setMissing(false) }} placeholder="ex. dormir até tarde" error={missing} />
        <Field label="Anglais" lang="EN" value={en} onChange={v => { setEn(v); setMissing(false) }} placeholder="ex. a lie-in" error={missing}>
          {missing && <Err>Remplis au moins l’un des deux.</Err>}
        </Field>
        <Field label="Exemple" value={example} onChange={setExample} placeholder="Une phrase où tu l’as vu" optional />
        <PackSelect packId={packId} optional={!editing} onOpen={() => setView('pack')} />
      </div>
    </SheetFrame>
  )
}

/* ---------- Choisir un pack (+ créer un pack) ---------- */

export function ChoosePack({ selected, onPick, onBack, title = 'Choisir un pack', allowNone = true, cta = 'Valider' }: {
  selected: string | null; onPick: (id: string | null) => void; onBack?: () => void; title?: string; allowNone?: boolean; cta?: string
}) {
  const packs = usePacksWithCounts()
  const [sel, setSel] = useState<string | null>(selected)
  const [creating, setCreating] = useState(false)
  if (creating) return <CreatePack onDone={id => { setCreating(false); if (id) setSel(id) }} />
  const row = (key: string, icon: ReactNode, name: string, sub: string | null, on: boolean, onClick: () => void, first: boolean) => (
    <button key={key} type="button" role="radio" aria-checked={on} onClick={onClick}
      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '10px 0', textAlign: 'left', borderTop: first ? undefined : '1px solid var(--line)' }}>
      {icon}
      <span style={{ flex: 1 }}><b style={{ display: 'block', fontWeight: 600 }}>{name}</b>{sub && <span style={{ fontSize: 13, color: 'var(--muted)' }}>{sub}</span>}</span>
      <RadioDot on={on} />
    </button>
  )
  return (
    <SheetFrame title={title} footer={<Btn kind={!allowNone && !sel ? 'disabled' : 'primary'} onClick={() => onPick(sel)}>{cta}</Btn>}>
      {allowNone && <p className="muted" style={{ fontSize: 15, margin: '-10px 0 12px' }}>Un mot ne peut être que dans un pack.</p>}
      <div role="radiogroup">
        {allowNone && row('none', <span style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--grey)', color: 'var(--muted)', display: 'grid', placeItems: 'center', flex: 'none' }}><CircleDashed size={18} /></span>, 'Aucun pack', null, sel === null, () => setSel(null), true)}
        {packs.map((p, i) => row(p.id, <PackIcon icon={p.icon} tone={p.tone as Tone} size={36} />, p.name, motsLabel(p.count), sel === p.id, () => setSel(p.id), !allowNone && i === 0))}
      </div>
      <button type="button" onClick={() => setCreating(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0 0', borderTop: '1px solid var(--line)', color: 'var(--navy)', fontWeight: 600 }}>
        <span style={{ width: 36, height: 36, borderRadius: 10, border: '1.5px dashed var(--t200)', display: 'grid', placeItems: 'center' }}><Plus size={18} /></span>Créer un pack
      </button>
      {onBack && <span hidden />}
    </SheetFrame>
  )
}

const NEW_PACK_LOOKS: [string, Tone][] = [['bookmark', 'pink'], ['trophy', 'purple'], ['folder', 'green'], ['bookmark', 'amber'], ['folder', 'teal'], ['trophy', 'red']]

export function CreatePack({ onDone, pack }: { onDone: (id: string | null) => void; pack?: Pack }) {
  const [name, setName] = useState(pack?.name ?? '')
  const packs = useLiveQuery(() => db.packs.toArray(), [], [])
  const taken = packs.some(p => p.id !== pack?.id && p.name.toLowerCase() === name.trim().toLowerCase())
  const ready = name.trim() && !taken
  const create = async () => {
    if (!ready) return
    if (pack) { await db.packs.update(pack.id, { name: name.trim() }); onDone(pack.id); return }
    const [icon, tone] = NEW_PACK_LOOKS[packs.length % NEW_PACK_LOOKS.length]
    const id = `p${Date.now().toString(36)}`
    await db.packs.add({ id, name: name.trim(), kind: 'mine', icon, tone, createdAt: Date.now() })
    onDone(id)
  }
  return (
    <SheetFrame title={pack ? 'Renommer le pack' : 'Créer un pack'} footer={<Btn kind={ready ? 'primary' : 'disabled'} onClick={create}>{pack ? 'Enregistrer' : 'Créer le pack'}</Btn>}>
      <label style={{ display: 'block' }}>
        <b style={{ fontWeight: 600, fontSize: 15 }}>Nom</b>
        <span style={{ marginTop: 8, height: 48, borderRadius: 14, background: taken ? '#fff' : 'var(--t50)', padding: '0 14px', display: 'flex', alignItems: 'center', gap: 8, boxShadow: taken ? '0 0 0 2px var(--red)' : undefined }}>
          <input value={name} maxLength={MAX_PACK_NAME} onChange={e => setName(e.target.value)} autoFocus placeholder="Verbes du match"
            style={{ flex: 1, minWidth: 0, height: '100%', fontSize: 16, fontWeight: 500, outline: 'none' }} />
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>{name.length}/{MAX_PACK_NAME}</span>
        </span>
      </label>
      {taken
        ? <Err>Tu as déjà un pack qui s’appelle comme ça.</Err>
        : !pack && <p className="muted" style={{ fontSize: 14, marginTop: 12 }}>Le pack démarre vide. Ajoute des mots depuis Mes mots, ou complète-le avec un pack de Gaston.</p>}
    </SheetFrame>
  )
}
