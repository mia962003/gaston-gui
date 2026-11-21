import { useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, Plus, Search, Trash2 } from 'lucide-react'
import panda from '../assets/panda.svg'
import { Btn, Card, Pos, SpeakBtn, StreakCard, TabHeader, Translations } from '../ui/kit'
import { db, defaultPackFor } from '../db'
import { dayKey, dayMonth, greeting, streak, weekDone, weekIndex } from '../dates'
import { SheetFrame, useNav } from '../nav'
import { useWordOfTheDay } from '../motDuJour'
import { PandaCard } from '../ui/PandaCard'
import { useQueue } from '../queue'

const SECONDS_PER_CARD = 15

// one line, always: the text shrinks a little when the numbers get long (3 digits of cards, 2 of minutes)
function FitLine({ children, style }: { children: string; style: React.CSSProperties }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.fontSize = '16px'
      if (el.scrollWidth > el.clientWidth) el.style.fontSize = `${Math.floor(16 * el.clientWidth / el.scrollWidth * 10) / 10}px`
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [children])
  return <p ref={ref} style={{ ...style, whiteSpace: 'nowrap', overflow: 'hidden' }}>{children}</p>
}

function Ring({ pct }: { pct: number }) {
  return (
    <span style={{ width: 48, height: 48, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center',
      background: `conic-gradient(var(--navy) ${pct * 3.6}deg, rgba(25,51,158,.14) 0)` }}>
      <span style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--t50)', display: 'grid', placeItems: 'center', fontSize: pct < 100 ? 13 : 10.5, lineHeight: 1, textBox: 'trim-both cap alphabetic', fontWeight: 700, color: 'var(--navy)', fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>
    </span>
  )
}

// The mot du jour was already in his cards with progress (or came from a pack): ask before removing it
function RemoveMot({ id, fr }: { id: number; fr: string }) {
  const nav = useNav()
  return (
    <SheetFrame footer={<>
      <Btn kind="danger" onClick={async () => { await db.words.delete(id); nav.closeSheet(); nav.toast('Ce mot a été retiré de tes cartes.') }}>Retirer de mes cartes</Btn>
      <Btn kind="secondary" style={{ marginTop: 12 }} onClick={nav.closeSheet}>Annuler</Btn>
    </>}>
      <div style={{ textAlign: 'center' }}>
        <span style={{ width: 64, height: 64, borderRadius: 999, background: 'var(--red-bg)', color: 'var(--red)', display: 'inline-grid', placeItems: 'center' }}><Trash2 size={28} /></span>
        <h2 className="title" style={{ fontSize: 20, lineHeight: 1.2, marginTop: 16 }}>Retirer <span style={{ whiteSpace: 'nowrap' }}>«&nbsp;{fr}&nbsp;»&nbsp;?</span></h2>
        <p className="ink2" style={{ marginTop: 8 }}>Ce mot est déjà dans tes révisions. Ses progrès seront perdus.</p>
      </div>
    </SheetFrame>
  )
}

export function Accueil() {
  const nav = useNav()
  const total = useLiveQuery(() => db.words.count(), [])
  const q = useQueue()
  const days = useLiveQuery(() => db.days.toArray(), [])
  const motDuJour = useWordOfTheDay()
  const savedWord = useLiveQuery(async () => motDuJour ? (await db.words.where('fr').equals(motDuJour.fr).first()) ?? null : null, [motDuJour?.fr])
  const [justAdded, setJustAdded] = useState(false)
  // Keep the mot du jour card exactly where it is on screen when the cards above change size
  const anchor = useRef<HTMLDivElement>(null)
  const anchorTop = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (anchorTop.current === null || !anchor.current) return
    const delta = anchor.current.getBoundingClientRect().top - anchorTop.current
    const scroller = anchor.current.closest('.layer')
    if (delta && scroller) scroller.scrollTop += delta
  })
  // wait for the data so the first card shown is the right one (no flash of the empty state)
  if (total === undefined || q === undefined || days === undefined || savedWord === undefined) return null
  const saved = savedWord ? 1 : 0

  const today = days.find(d => d.date === dayKey())
  // tapping again undoes it; if he already had the word with progress (or from a pack), ask first
  const toggleMot = async () => {
    if (savedWord && (savedWord.source !== 'jour' || savedWord.srs)) {
      nav.openSheet(<RemoveMot id={savedWord.id!} fr={savedWord.fr} />)
      return
    }
    // hold the card in place while the data updates (a few renders), then let go
    anchorTop.current = anchor.current?.getBoundingClientRect().top ?? null
    window.setTimeout(() => { anchorTop.current = null }, 1000)
    if (savedWord) {
      await db.words.delete(savedWord.id!)
      nav.toast('Ce mot a été retiré de tes cartes.')
      return
    }
    setJustAdded(true)
    if (!motDuJour) return
    await db.words.add({ ...motDuJour, packId: defaultPackFor(motDuJour.pos), source: 'jour', createdAt: Date.now(), due: 0 })
    nav.toast('Ce mot a été ajouté à tes cartes.')
  }

  let hero
  // nothing to study: the search pill takes the shadow instead of the first card
  const calm = !(q.total > 0)
  if (total === 0) {
    hero = <PandaCard title="Rien à réviser !" text="Lis des posts et des actus pour trouver de nouveaux mots, ou découvre les packs." />
  } else if (q.total > 0) {
    const due = q.total
    const reviewed = today?.reviewed ?? 0
    const pct = Math.round((reviewed / (reviewed + due)) * 100)
    const min = Math.max(1, Math.round((due * SECONDS_PER_CARD) / 60))
    hero = (
      <div style={{ position: 'relative', borderRadius: 28, padding: '24px 20px 20px', background: 'linear-gradient(160deg,#E2EAFF,#C4D4FF)', boxShadow: '0 8px 24px rgba(25,51,158,.1)' }}>
        <img src={panda} alt="Gaston" style={{ position: 'absolute', right: 24, top: -20, width: 113, transform: 'rotate(2deg)' }} />
        <h2 className="h2" style={{ fontSize: 20, paddingRight: 130 }}>Révision du jour</h2>
        <FitLine style={{ color: 'var(--ink2)', margin: '4px 0 24px', marginRight: 120 }}>{`${due} carte${due > 1 ? 's' : ''} · environ ${min} min`}</FitLine>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Ring pct={pct} /><Btn onClick={() => nav.push('Revision')}>{reviewed > 0 ? 'Continuer la révision' : 'Commencer la révision'}</Btn>
        </div>
      </div>
    )
  } else {
    hero = <PandaCard text="Tu as terminé tes révisions pour aujourd’hui !" />
  }

  return (
    <main className="page">
      <TabHeader title={greeting()} sub={dayMonth()} />
      {hero}
      <StreakCard streak={streak(days)} week={weekDone(days)} todayIndex={weekIndex()} style={{ marginTop: 16 }} />
      <button type="button" onClick={() => nav.push('NouveauMot')}
        style={{ marginTop: 14, width: '100%', height: 60, borderRadius: 999, background: '#fff', padding: '8px 8px 8px 20px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', color: 'var(--ink)',
          boxShadow: `inset 0 0 0 1px var(--line)${calm ? ', 0 6px 16px rgba(25,51,158,.10)' : ''}` }}>
        <Search size={22} color="var(--navy)" />
        <b style={{ flex: 1, fontWeight: 600 }}>Chercher un nouveau mot</b>
        <span style={{ width: 44, height: 44, borderRadius: 999, background: 'var(--navy)', color: '#fff', display: 'grid', placeItems: 'center', flex: 'none' }}><ArrowRight size={20} /></span>
      </button>
      {motDuJour && <div ref={anchor}><Card style={{ marginTop: 16 }}>
        <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--muted)', marginBottom: -6 }}>Le mot du jour</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="title" style={{ fontSize: 25, lineHeight: 1.15, color: 'var(--blue)' }}>{motDuJour.fr}</div>
          <SpeakBtn text={motDuJour.fr} />
        </div>
        {motDuJour.pos && <div style={{ marginTop: 4 }}><Pos>{motDuJour.pos}</Pos></div>}
        <div style={{ margin: '16px 0' }}><Translations pt={motDuJour.pt} en={motDuJour.en} size={16} /></div>
        <button type="button" className="btn" onClick={toggleMot} aria-pressed={saved > 0}
          style={{ background: saved ? 'var(--t50)' : 'var(--navy)', color: saved ? 'var(--navy)' : '#fff', boxShadow: saved ? 'inset 0 0 0 1.5px var(--blue)' : 'none',
            transition: 'background .3s, color .3s, box-shadow .3s, transform .15s'}}>
          {saved
            ? <><span key="ok" className={justAdded ? 'pop' : undefined} style={{ display: 'grid' }}><Check size={20} strokeWidth={2.5} /></span>Ajouté à mes cartes</>
            : <><Plus size={20} />Ajouter à mes cartes</>}
        </button>
      </Card></div>}
    </main>
  )
}
