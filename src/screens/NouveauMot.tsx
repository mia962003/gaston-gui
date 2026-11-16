import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Mic, Pencil, Plus, Search, SearchX } from 'lucide-react'
import panda from '../assets/panda.svg'
import { db, wordKey } from '../db'
import { useNav } from '../nav'
import { Btn, Card, SubHeader } from '../ui/kit'
import { cardWord, firstEn, firstPt, search, type Hit, type Lemma } from '../dict'
import { DefinitionSheet, addFromDict } from '../sheets/Definition'
import { ChoosePack, WordForm } from '../sheets/WordSheets'

type SR = { lang: string; interimResults: boolean; continuous: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: (e: { error: string }) => void; start: () => void; abort: () => void }
const Recognition = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition

let voiceBroken = false // the iPhone refused dictation once: hide the microphone for this session

function Field({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const nav = useNav()
  const ref = useRef<HTMLInputElement>(null)
  const rec = useRef<SR | null>(null)
  const safety = useRef<number | undefined>(undefined)
  const [listening, setListening] = useState(false)
  const [, rerender] = useState(0)
  useEffect(() => { const t = setTimeout(() => ref.current?.focus(), 380); return () => clearTimeout(t) }, [])
  useEffect(() => () => { rec.current?.abort(); window.clearTimeout(safety.current) }, [])
  const stop = () => { window.clearTimeout(safety.current); try { rec.current?.abort() } catch { /* already stopped */ } rec.current = null; setListening(false) }
  // tap to talk, tap again to cancel; it also stops by itself after 8 seconds
  const toggle = () => {
    if (listening) { stop(); return }
    if (!Recognition) return
    try {
      ref.current?.blur()
      const r = new Recognition()
      r.lang = 'fr-FR'; r.interimResults = false; r.continuous = false
      r.onresult = e => { setQ(e.results[0][0].transcript); stop() }
      r.onerror = e => {
        stop()
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { voiceBroken = true; rerender(x => x + 1); nav.toast('La dictée n’est pas disponible ici. Tape le mot à la place.') }
      }
      r.onend = () => { window.clearTimeout(safety.current); rec.current = null; setListening(false) }
      rec.current = r
      setListening(true)
      r.start()
      safety.current = window.setTimeout(stop, 8000)
    } catch {
      stop(); voiceBroken = true; rerender(x => x + 1)
      nav.toast('La dictée n’est pas disponible ici. Tape le mot à la place.')
    }
  }
  return (
    <div style={{ margin: '4px 2px 0', height: 58, borderRadius: 16, background: '#fff', boxShadow: '0 0 0 2px var(--blue)', display: 'flex', alignItems: 'center', gap: 12, padding: '0 8px 0 16px' }}>
      <Search size={20} color="var(--navy)" />
      <input ref={ref} type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher un nouveau mot" aria-label="Chercher un nouveau mot"
        autoCapitalize="none" autoComplete="off" spellCheck={false} enterKeyHint="search" style={{ flex: 1, minWidth: 0, height: '100%', fontSize: 17, outline: 'none' }} />
      {Recognition && !voiceBroken && (
        <button type="button" aria-label={listening ? 'Arrêter la dictée' : 'Dire un mot'} aria-pressed={listening} onClick={toggle} className={listening ? 'pulse' : undefined}
          style={{ width: 42, height: 42, borderRadius: 999, background: listening ? 'var(--navy)' : 'var(--t50)', color: listening ? '#fff' : 'var(--navy)', display: 'grid', placeItems: 'center', flex: 'none', transition: 'background .2s' }}>
          <Mic size={20} />
        </button>
      )}
    </div>
  )
}

function ResultRow({ hit, last }: { hit: Hit; last: boolean }) {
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
      nav.openSheet(<ChoosePack title={`Choisir un pack pour «\u00a0${cardWord(l)}\u00a0»`} selected={undefined} cta="Ajouter à mes cartes" onPick={async id => {
        await addFromDict(hit, id); nav.closeSheet(); nav.toast('Ce mot a été ajouté à tes cartes.')
      }} />)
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
  const [res, setRes] = useState<{ q: string; exact: Hit[]; near: Lemma[] } | null>(null)
  useEffect(() => {
    const t = q.trim()
    if (!t) { setRes(null); return }
    const timer = setTimeout(() => search(t).then(r => setRes({ q: t, ...r })), 250)
    return () => clearTimeout(timer)
  }, [q])

  const t = q.trim()
  const handBtn = <Btn kind="secondary" icon={Pencil} onClick={() => nav.openSheet(<WordForm initial={{ fr: t }} />)}>Ajouter «&nbsp;{t}&nbsp;» à la main</Btn>
  const centered = (state: ReactNode) => (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '24px 12px 0' }}>{state}</div>
  )

  let body: ReactNode
  if (!t) {
    body = centered(<>
      <img src={panda} alt="Gaston" style={{ width: 150, marginBottom: 20 }} />
      <p className="ink2">Tape ou dis un mot en français,<br />en portugais ou en anglais.</p>
    </>)
  } else if (res && res.q === t && res.exact.length === 0 && res.near.length === 0) {
    body = centered(<>
      <span style={{ width: 72, height: 72, borderRadius: 999, background: 'var(--t100)', color: 'var(--navy)', display: 'grid', placeItems: 'center', marginBottom: 20 }}><SearchX size={32} /></span>
      <h2 className="h2">Aucun résultat pour «&nbsp;{t}&nbsp;»</h2>
      <p className="ink2" style={{ marginTop: 8, maxWidth: 290 }}>Vérifie l’orthographe, ou ajoute le mot toi-même.</p>
      <div style={{ marginTop: 24, width: '100%' }}>{handBtn}</div>
    </>)
  } else if (res) {
    const hits: Hit[] = [...res.exact, ...res.near.map(lemma => ({ lemma }))]
    body = (
      <>
        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)', margin: '32px 0 8px' }}>{res.exact.length ? 'Résultats' : 'Tu voulais dire…'}</p>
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
