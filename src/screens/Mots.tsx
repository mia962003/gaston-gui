import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ListFilter, Plus, Search, SearchX, X } from 'lucide-react'
import panda from '../assets/panda.svg'
import { db, norm, wordKey, type Word } from '../db'
import { SheetFrame, useNav } from '../nav'
import { Btn, Card, CheckBox, Quoted, RadioDot, TabHeader } from '../ui/kit'
import { cardWord, search, typos, type Hit } from '../dict'
import { ResultRow } from './NouveauMot'
import { Tag } from '../ui/Tag'
import { FicheMot, WordForm, motsLabel, usePacksWithCounts } from '../sheets/WordSheets'

type Sort = 'recent' | 'pack' | 'alpha'
const sectionLabel = { fontSize: 13, fontWeight: 600, color: 'var(--muted)', margin: '4px 0 8px' } as const
const SORT_LABEL: Record<Sort, string> = { recent: 'Récents', pack: 'Par pack', alpha: 'Ordre alphabétique' }
const NO_PACK = '__none'

// kept while the app is open, so switching tabs doesn't reset his choices
let saved: { sort: Sort; packs: string[]; missing: boolean } = { sort: 'recent', packs: [], missing: false }
const isMissing = (w: { pt?: string; en?: string; example?: string }) => !w.pt?.trim() || !w.en?.trim() || !w.example?.trim()

export function MotsFab() {
  const nav = useNav()
  return (
    <div style={{ position: 'absolute', left: 20, right: 20, bottom: 'calc(96px + var(--bottom))', zIndex: 31 }}>
      <Btn icon={Plus} style={{ boxShadow: '0 10px 30px rgba(25,51,158,.3)' }} onClick={() => nav.openSheet(<WordForm />)}>Ajouter un nouveau mot</Btn>
    </div>
  )
}

function Empty({ icon, title, text, cta }: { icon: 'panda' | 'search'; title: string; text: string; cta?: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '0 12px' }}>
      {icon === 'panda'
        ? <img src={panda} alt="Gaston" style={{ width: 120, marginBottom: 20 }} />
        : <span style={{ width: 72, height: 72, borderRadius: 999, background: 'var(--t100)', color: 'var(--navy)', display: 'grid', placeItems: 'center', marginBottom: 20 }}><SearchX size={32} /></span>}
      <h2 className="h2">{title}</h2>
      <p className="ink2" style={{ marginTop: 8, maxWidth: 290 }}>{text}</p>
      {cta && <div style={{ marginTop: 24, width: '100%' }}>{cta}</div>}
    </div>
  )
}

export function SearchBar({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  return (
    <label className={`searchbar ${q ? 'on' : ''}`}>
      <Search size={20} />
      <input type="search" value={q} onChange={e => setQ(e.target.value)}
        placeholder="Chercher un mot" aria-label="Chercher un mot" autoCapitalize="none" autoComplete="off" spellCheck={false}
        style={{ flex: 1, minWidth: 0, height: '100%', fontSize: 16, color: 'var(--ink)', outline: 'none' }} />
      {q && <button type="button" aria-label="Effacer" onClick={() => setQ('')} style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', color: 'var(--muted)' }}><X size={18} /></button>}
    </label>
  )
}

function FilterSheet({ sort, packs, missing, missingCount, onApply }: { sort: Sort; packs: string[]; missing: boolean; missingCount: number; onApply: (s: Sort, p: string[], m: boolean) => void }) {
  const all = usePacksWithCounts()
  const [s, setS] = useState(sort)
  const [p, setP] = useState(packs)
  const [m, setM] = useState(missing)
  const toggle = (id: string) => setP(cur => cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id])
  const check = (key: string, label: string, on: boolean, onClick: () => void) => (
    <button key={key} type="button" role="checkbox" aria-checked={on} onClick={onClick} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', textAlign: 'left' }}>
      <span style={{ flex: 1 }}>{label}</span>
      <CheckBox on={on} />
    </button>
  )
  const radio = (v: Sort) => (
    <button key={v} type="button" role="radio" aria-checked={s === v} onClick={() => setS(v)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', textAlign: 'left' }}>
      <span style={{ flex: 1 }}>{SORT_LABEL[v]}</span>
      <RadioDot on={s === v} />
    </button>
  )
  const section = (title: string, children: ReactNode, first = false) => (
    <div style={{ padding: first ? '0 0 22px' : '22px 0', borderTop: first ? undefined : '1px solid var(--line)' }}>
      <h3 style={{ fontSize: 17, fontWeight: 700 }}>{title}</h3><div style={{ marginTop: 10 }}>{children}</div>
    </div>
  )
  return (
    <SheetFrame title="Trier et filtrer" footer={
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="button" onClick={() => { setS('recent'); setP([]); setM(false) }} style={{ height: 44, padding: '0 16px', fontWeight: 600, color: 'var(--ink2)' }}>Réinitialiser</button>
        <Btn style={{ flex: 1 }} onClick={() => onApply(s, p, m)}>Afficher les résultats</Btn>
      </div>
    }>
      {section('Trier par', <div role="radiogroup">{(['recent', 'pack', 'alpha'] as Sort[]).map(radio)}</div>, true)}
      {section('Packs', <>
        {check('all', 'Tous les packs', p.length === 0, () => setP([]))}
        {all.map(pk => check(pk.id, pk.name, p.includes(pk.id), () => toggle(pk.id)))}
        {check(NO_PACK, 'Sans pack', p.includes(NO_PACK), () => toggle(NO_PACK))}
      </>)}
      {missingCount > 0 && section('À compléter', check('missing', `Infos manquantes (${missingCount})`, m, () => setM(v => !v)))}
    </SheetFrame>
  )
}

function WordRow({ w, tag, last, onOpen }: { w: Word; tag: ReactNode; last: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0', textAlign: 'left', borderBottom: last ? undefined : '1px solid var(--line)' }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b style={{ fontWeight: 600 }}>{w.fr}</b> {w.pos && <span style={{ fontSize: 13, color: 'var(--muted)', fontStyle: 'italic' }}>{w.pos}</span>}
        <span style={{ display: 'block', fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[w.pt, w.en].filter(Boolean).join(' · ')}</span>
      </span>
      {tag}
    </button>
  )
}

export function Mots() {
  const nav = useNav()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>(saved.sort)
  const [packFilter, setPackFilter] = useState<string[]>(saved.packs)
  const [missing, setMissing] = useState(saved.missing)
  const words = useLiveQuery(() => db.words.orderBy('createdAt').reverse().toArray(), [], undefined)
  const packs = usePacksWithCounts()
  // the search also looks in Gaston's dictionary (words he doesn't have yet)
  const [dict, setDict] = useState<{ q: string; hits: Hit[] }>({ q: '', hits: [] })
  useEffect(() => {
    const t = q.trim()
    if (!t) { setDict({ q: '', hits: [] }); return }
    const timer = setTimeout(async () => {
      const have = new Set((await db.words.toArray()).map(w => wordKey(w.fr)))
      const r = await search(t, 14)
      setDict({ q: t, hits: r.hits.filter(h => !have.has(wordKey(cardWord(h.lemma)))) })
    }, 250)
    return () => clearTimeout(timer)
  }, [q])
  if (!words) return null

  const packName = new Map(packs.map(p => [p.id, p.name]))
  const packOrder = new Map(packs.map((p, i) => [p.id, i]))
  const nq = norm(q)
  let list = words.filter(w => packFilter.length === 0 || packFilter.includes(w.packId ?? NO_PACK))
  if (missing) list = list.filter(isMissing)
  const missingCount = words.filter(isMissing).length
  const filtered = list.length !== words.length
  // his words first: the exact word, words starting with it, words containing it, translations, then a typo (from 4 letters)
  // at most 10 results in all: up to 5 of his words, the dictionary fills the rest
  if (nq) {
    const key = nq.replace(/^(le |la |les |l'|l’|un |une |des |se |s'|s’)/, '')
    const score = (w: Word) => {
      const k = wordKey(w.fr)
      if (k === key) return 0
      if (k.startsWith(key)) return 1
      if (norm(w.fr).includes(nq)) return 2
      if (norm(w.pt).includes(nq) || norm(w.en).includes(nq)) return 3
      if (key.length >= 4 && Math.min(typos(key, k, 1), k.length > key.length ? typos(key, k.slice(0, key.length), 1) : 2) === 1) return 4
      return -1
    }
    list = list.map(w => ({ w, s: score(w) })).filter(x => x.s >= 0).sort((a, b) => a.s - b.s || wordKey(a.w.fr).length - wordKey(b.w.fr).length).map(x => x.w)
  }
  const fromDict = nq && dict.q === q.trim() ? dict.hits : []
  if (nq) list = list.slice(0, fromDict.length ? 5 : 10)
  const dictShown = fromDict.slice(0, 10 - list.length)
  if (sort === 'alpha' && !nq) list = [...list].sort((a, b) => wordKey(a.fr).localeCompare(wordKey(b.fr), 'fr'))
  if (sort === 'pack' && !nq) list = [...list].sort((a, b) => (packOrder.get(a.packId ?? '') ?? 999) - (packOrder.get(b.packId ?? '') ?? 999))

  const apply = (s: Sort, p: string[], m: boolean) => { setSort(s); setPackFilter(p); setMissing(m); saved = { sort: s, packs: p, missing: m }; nav.closeSheet() }
  const openFilter = () => nav.openSheet(<FilterSheet sort={sort} packs={packFilter} missing={missing} missingCount={missingCount || (missing ? 1 : 0)} onApply={apply} />)
  const header = <TabHeader title="Mes mots" sub={motsLabel(words.length)} />

  // empty states sit exactly halfway between the content above and the floating button
  const centered = (above: ReactNode, state: ReactNode) => (
    <main style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--top) 20px calc(150px + var(--bottom))' }}>
      {above}<div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingTop: 24 }}>{state}</div>
    </main>
  )

  if (words.length === 0) {
    return centered(header, <Empty icon="panda" title="Pas encore de mots" text="Les mots que tu gardes en lisant ou en cherchant arriveront ici." />)
  }

  const toolbar = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '16px 0 12px' }}>
      <span style={{ color: 'var(--muted)', fontSize: 15 }}>{SORT_LABEL[sort]}{filtered ? ' · filtré' : ''}</span>
      <button type="button" onClick={openFilter} style={{ height: 48, padding: '0 18px', borderRadius: 999, background: '#fff', boxShadow: filtered ? 'inset 0 0 0 1.5px var(--blue)' : 'inset 0 0 0 1px var(--line)', display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 600, color: filtered ? 'var(--navy)' : 'var(--ink2)' }}>
        <ListFilter size={18} />Trier et filtrer
      </button>
    </div>
  )

  // one page for both the list and "no match", so the search field (and the keyboard) never resets while typing
  const state = list.length > 0 || dictShown.length > 0 ? null : nq
    ? (dict.q === q.trim()
        ? <Empty icon="search" title="Aucun mot ne correspond" text={`«\u00a0${q.trim()}\u00a0» n’est ni dans tes mots, ni dans le dictionnaire.`}
            cta={<Btn kind="secondary" icon={Plus} onClick={() => nav.openSheet(<WordForm initial={{ fr: q.trim() }} />)}><Quoted before={'Ajouter «\u00a0'} word={q.trim()} after={'\u00a0» à la main'} /></Btn>} />
        : <div />)
    : <Empty icon="search" title="Aucun mot ne correspond" text={missing ? "Tous ces mots sont complets." : "Aucun de tes mots n’est dans ces packs."}
        cta={<Btn kind="secondary" onClick={() => apply('recent', [], false)}>Réinitialiser les filtres</Btn>} />

  return (
    <main className="page" style={{ paddingBottom: state ? 'calc(150px + var(--bottom))' : 'calc(174px + var(--bottom))', display: 'flex', flexDirection: 'column' }}>
      {header}
      <SearchBar q={q} setQ={setQ} />
      {toolbar}
      {state
        ? <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingTop: 24 }}>{state}</div>
        : <>
            {nq && list.length > 0 && <p style={sectionLabel}>Dans tes mots</p>}
            {list.length > 0 && <Card style={{ padding: '2px 20px' }}>
              {list.map((w, i) => {
                const tag = sort === 'recent'
                  ? (!w.srs ? <Tag kind="new">Nouveau</Tag> : null)
                  : (w.packId && packName.get(w.packId) ? <Tag>{packName.get(w.packId)}</Tag> : null)
                return <WordRow key={w.id} w={w} tag={tag} last={i === list.length - 1} onOpen={() => nav.openSheet(<FicheMot id={w.id!} />)} />
              })}
            </Card>}
            {dictShown.length > 0 && <>
              <p style={{ ...sectionLabel, marginTop: list.length ? 24 : 4 }}>Dans le dictionnaire</p>
              <Card style={{ padding: '2px 16px' }}>{dictShown.map((h, i) => <ResultRow key={h.lemma.w + h.lemma.p} hit={h} last={i === dictShown.length - 1} />)}</Card>
            </>}
          </>}
    </main>
  )
}
