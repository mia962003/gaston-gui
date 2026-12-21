import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Pencil, Plus, Search, SearchX, X } from 'lucide-react'
import panda from '../assets/panda.svg'
import { db, defaultPackFor, wordKey } from '../db'
import { useNav } from '../nav'
import { Btn, Card, Quoted, SubHeader } from '../ui/kit'
import { cardWord, firstEn, firstPt, search, type Hit } from '../dict'
import { DefinitionSheet, addFromDict } from '../sheets/Definition'
import { WordForm } from '../sheets/WordSheets'

function Field({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { const t = setTimeout(() => ref.current?.focus(), 380); return () => clearTimeout(t) }, [])
  return (
    <label className={`searchbar ${q ? 'on' : ''}`} style={{ margin: '4px 2px 0' }}>
      <Search size={20} />
      <input ref={ref} type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher un nouveau mot" aria-label="Chercher un nouveau mot"
        autoCapitalize="none" autoComplete="off" spellCheck={false} enterKeyHint="search" style={{ flex: 1, minWidth: 0, height: '100%', fontSize: 16, color: 'var(--ink)', outline: 'none' }} />
      {q && (
        <button type="button" aria-label="Effacer" onMouseDown={e => e.preventDefault()} onClick={() => { setQ(''); ref.current?.focus() }}
          style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', color: 'var(--muted)', flex: 'none' }}>
          <X size={18} />
        </button>
      )}
    </label>
  )
}

export function ResultRow({ hit, last }: { hit: Hit; last: boolean }) {
  const nav = useNav()
  const l = hit.lemma
  const saved = useLiveQuery(async () => {
    const k = wordKey(cardWord(l))
    return (await db.words.toArray()).find(w => wordKey(w.fr) === k) ?? null
  }, [l.w, l.p])
  const toggle = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (saved) {
      if (saved.srs || saved.source !== 'lire') return // only undo a word just added from here
      await db.words.delete(saved.id!); nav.toast('Ce mot a été retiré de tes cartes.')
    } else {
      await addFromDict(hit, defaultPackFor(l.p)); nav.toast('Ce mot a été ajouté à tes cartes.')
    }
  }
  return (
    <div role="button" tabIndex={0} onClick={() => nav.openSheet(<DefinitionSheet hit={hit} />)}
      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0', cursor: 'pointer', borderBottom: last ? undefined : '1px solid var(--line)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b style={{ fontWeight: 600 }}>{cardWord(l)}</b>{l.p && <> <span style={{ fontSize: 14, color: 'var(--muted)', fontStyle: 'italic' }}>{l.p}</span></>}
        {firstPt(l) && <div style={{ fontSize: 14, color: 'var(--ink2)', marginTop: 2 }}>{firstPt(l)}</div>}
        {firstEn(l) && <div style={{ fontSize: 14, color: 'var(--ink2)' }}>{firstEn(l)}</div>}
      </div>
      <button type="button" aria-label={saved ? 'Retirer' : 'Ajouter'} onClick={toggle}
        style={{ width: 38, height: 38, borderRadius: 999, background: saved ? 'var(--blue)' : 'var(--t50)', color: saved ? '#fff' : 'var(--navy)', display: 'grid', placeItems: 'center', flex: 'none', transition: 'background .2s' }}>
        {saved ? <span key="c" className="pop" style={{ display: 'grid' }}><Check size={18} strokeWidth={2.5} /></span> : <Plus size={18} />}
      </button>
    </div>
  )
}

export function NouveauMot({ initial = '' }: { initial?: string }) {
  const nav = useNav()
  const [q, setQ] = useState(initial)
  const [res, setRes] = useState<{ q: string; hits: Hit[]; guess: boolean } | null>(null)
  useEffect(() => {
    const t = q.trim()
    if (!t) { setRes(null); return }
    const timer = setTimeout(() => search(t).then(r => setRes({ q: t, ...r })), 250)
    return () => clearTimeout(timer)
  }, [q])

  const t = q.trim()
  const handBtn = <Btn kind="secondary" icon={Pencil} onClick={() => nav.openSheet(<WordForm initial={{ fr: t }} />)}><Quoted before={'Ajouter «\u00a0'} word={t} after={'\u00a0» à la main'} /></Btn>
  const centered = (state: ReactNode) => (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '24px 12px 0' }}>{state}</div>
  )

  let body: ReactNode
  if (!t) {
    body = centered(<>
      <img src={panda} alt="Gaston" style={{ width: 150, marginBottom: 20 }} />
      <p className="ink2">Tape un mot en français,<br />en portugais ou en anglais.</p>
    </>)
  } else if (res && res.q === t && res.hits.length === 0) {
    body = centered(<>
      <span style={{ width: 72, height: 72, borderRadius: 999, background: 'var(--t100)', color: 'var(--navy)', display: 'grid', placeItems: 'center', marginBottom: 20 }}><SearchX size={32} /></span>
      <h2 className="h2">Aucun résultat pour «&nbsp;{t}&nbsp;»</h2>
      <p className="ink2" style={{ marginTop: 8, maxWidth: 290 }}>Vérifie l’orthographe, ou ajoute le mot toi-même.</p>
      <div style={{ marginTop: 24, width: '100%' }}>{handBtn}</div>
    </>)
  } else if (res) {
    const hits = res.hits
    body = (
      <>
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)', margin: '32px 0 8px' }}>{res.guess ? 'Tu voulais dire…' : 'Résultats'}</p>
        <Card style={{ padding: '2px 16px' }}>{hits.map((h, i) => <ResultRow key={h.lemma.w + h.lemma.p + i} hit={h} last={i === hits.length - 1} />)}</Card>
        <div style={{ marginTop: 16 }}>{handBtn}</div>
      </>
    )
  }

  return (
    <main style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--top) 20px calc(106px + var(--bottom))' }}>
      <SubHeader title="Nouveau mot" onBack={nav.pop} />
      <Field q={q} setQ={setQ} />
      {body}
    </main>
  )
}
