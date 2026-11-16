import { useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, Plus, Search, Trash2 } from 'lucide-react'
import panda from '../assets/panda.svg'
import { Btn, Card, Pos, SpeakBtn, StreakCard, TabHeader, Translations } from '../ui/kit'
import { db } from '../db'
import { ChoosePack } from '../sheets/WordSheets'
import { dayKey, dayMonth, greeting, streak, weekDone, weekIndex } from '../dates'
import { SheetFrame, useNav } from '../nav'
import { wordOfTheDay } from '../data/packs'
import { PandaCard } from '../ui/PandaCard'
import { useQueue } from '../queue'

const SECONDS_PER_CARD = 15

function Ring({ pct }: { pct: number }) {
  return (
    <span style={{ width: 54, height: 54, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center',
      background: `conic-gradient(var(--navy) ${pct * 3.6}deg, rgba(25,51,158,.14) 0)` }}>
      <span style={{ width: 42, height: 42, borderRadius: '50%', background: 'var(--t50)', display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, color: 'var(--navy)' }}>{pct}%</span>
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
        <h2 className="title" style={{ fontSize: 24, lineHeight: 1.2, marginTop: 16 }}>Retirer <span style={{ whiteSpace: 'nowrap' }}>«&nbsp;{fr}&nbsp;»&nbsp;?</span></h2>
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
  const motDuJour = wordOfTheDay()
  const savedWord = useLiveQuery(async () => (await db.words.where('fr').equals(motDuJour.fr).first()) ?? null, [motDuJour.fr])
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
    const hold = () => {
      anchorTop.current = anchor.current?.getBoundingClientRect().top ?? null
      window.setTimeout(() => { anchorTop.current = null }, 1000)
    }
    if (savedWord) {
      hold()
      await db.words.delete(savedWord.id!)
      nav.toast('Ce mot a été retiré de tes cartes.')
      return
    }
    nav.openSheet(<ChoosePack title={`Choisir un pack pour «\u00a0${motDuJour.fr}\u00a0»`} selected={undefined} cta="Ajouter à mes cartes" onPick={async id => {
      hold(); setJustAdded(true); nav.closeSheet()
      await db.words.add({ ...motDuJour, packId: id, source: 'jour', createdAt: Date.now(), due: 0 })
      nav.toast('Ce mot a été ajouté à tes cartes.')
    }} />)
  }

  let hero
  if (total === 0) {
    hero = <PandaCard title="Rien à réviser !" text="Lis des posts et des actus pour trouver de nouveaux mots, ou découvre les packs." />
  } else if (q.total > 0) {
    const due = q.total
    const reviewed = today?.reviewed ?? 0
    const pct = Math.round((reviewed / (reviewed + due)) * 100)
    const min = Math.max(1, Math.round((due * SECONDS_PER_CARD) / 60))
    hero = (
      <div style={{ position: 'relative', borderRadius: 28, padding: '24px 20px 20px', background: 'linear-gradient(160deg,#E2EAFF,#C4D4FF)', boxShadow: '0 8px 24px rgba(25,51,158,.1)' }}>
        <img src={panda} alt="Gaston" style={{ position: 'absolute', right: 16, top: 12, width: 88 }} />
        <h2 className="h2" style={{ fontSize: 24, paddingRight: 100 }}>Révision du jour</h2>
        <p style={{ color: 'var(--ink2)', margin: '6px 0 24px', paddingRight: 100 }}>{due} carte{due > 1 ? 's' : ''} · environ {min} min</p>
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
      <button type="button" onClick={() => nav.push('NouveauMot')} className="card"
        style={{ marginTop: 16, width: '100%', padding: 16, display: 'flex', alignItems: 'center', gap: 16, textAlign: 'left' }}>
        <span style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--t50)', color: 'var(--navy)', display: 'grid', placeItems: 'center' }}><Search size={22} /></span>
        <b style={{ flex: 1, fontWeight: 600 }}>Chercher un nouveau mot</b>
        <span style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--navy)', color: '#fff', display: 'grid', placeItems: 'center' }}><ArrowRight size={18} /></span>
      </button>
      <div ref={anchor}><Card style={{ marginTop: 16 }}>
        <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--muted)', marginBottom: 2 }}>Le mot du jour</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="title" style={{ fontSize: 30, lineHeight: 1.15, color: 'var(--blue)' }}>{motDuJour.fr}</div>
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
      </Card></div>
    </main>
  )
}
