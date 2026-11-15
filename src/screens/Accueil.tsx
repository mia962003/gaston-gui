import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Check, Plus, Search } from 'lucide-react'
import panda from '../assets/panda.svg'
import { Btn, Card, Pos, SpeakBtn, StreakCard, TabHeader, Translations } from '../ui/kit'
import { db } from '../db'
import { dayKey, longDate, streak, weekDone, weekIndex } from '../dates'
import { useNav } from '../nav'
import { wordOfTheDay } from '../data/packs'

const SECONDS_PER_CARD = 15

function PandaCard({ title, text, extra }: { title?: string; text: string; extra?: string }) {
  // flat card with the panda on the left: first launch and "révisions faites"
  return (
    <div style={{ borderRadius: title ? 28 : 22, padding: title ? 20 : '16px 18px', display: 'flex', alignItems: 'center', gap: 16,
      background: title ? 'linear-gradient(160deg,#E2EAFF,#C4D4FF)' : '#E4EBFF', boxShadow: title ? '0 8px 24px rgba(25,51,158,.1)' : undefined }}>
      <img src={panda} alt="Gaston" style={{ width: 88, height: 80, flex: 'none' }} />
      <div>
        {title && <h2 className="h2" style={{ fontSize: 22 }}>{title}</h2>}
        <p style={{ fontSize: title ? 15 : 16, lineHeight: title ? 1.45 : 1.4, color: title ? 'var(--ink2)' : 'var(--ink)', marginTop: title ? 6 : 0 }}>{text}</p>
        {extra && <p style={{ fontSize: 15, lineHeight: 1.4, color: 'var(--ink2)', marginTop: 4 }}>{extra}</p>}
      </div>
    </div>
  )
}

function Ring({ pct }: { pct: number }) {
  return (
    <span style={{ width: 54, height: 54, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center',
      background: `conic-gradient(var(--navy) ${pct * 3.6}deg, rgba(25,51,158,.14) 0)` }}>
      <span style={{ width: 42, height: 42, borderRadius: '50%', background: 'var(--t50)', display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, color: 'var(--navy)' }}>{pct}%</span>
    </span>
  )
}

export function Accueil() {
  const nav = useNav()
  const total = useLiveQuery(() => db.words.count(), [])
  const due = useLiveQuery(() => db.words.where('due').belowOrEqual(Date.now()).count(), [])
  const days = useLiveQuery(() => db.days.toArray(), [])
  const motDuJour = wordOfTheDay()
  const saved = useLiveQuery(() => db.words.where('fr').equals(motDuJour.fr).count(), [motDuJour.fr])
  const [justAdded, setJustAdded] = useState(false)
  // wait for the data so the first card shown is the right one (no flash of the empty state)
  if (total === undefined || due === undefined || days === undefined || saved === undefined) return null

  const today = days.find(d => d.date === dayKey())
  const addMot = async () => {
    setJustAdded(true)
    await db.words.add({ ...motDuJour, packId: null, source: 'jour', createdAt: Date.now(), due: 0 })
    nav.toast(`«\u00a0${motDuJour.fr}\u00a0» a été ajouté à tes cartes.`)
  }

  let hero
  if (total === 0) {
    hero = <PandaCard title="Rien à réviser !" text="Lis des posts et des actus pour trouver de nouveaux mots, ou découvre les packs." />
  } else if (due > 0) {
    const reviewed = today?.reviewed ?? 0
    const pct = Math.round((reviewed / (reviewed + due)) * 100)
    const min = Math.max(1, Math.round((due * SECONDS_PER_CARD) / 60))
    hero = (
      <div style={{ position: 'relative', borderRadius: 28, padding: '24px 20px 20px', background: 'linear-gradient(160deg,#E2EAFF,#C4D4FF)', boxShadow: '0 8px 24px rgba(25,51,158,.1)' }}>
        <img src={panda} alt="Gaston" style={{ position: 'absolute', right: 16, top: 12, width: 88 }} />
        <h2 className="h2" style={{ fontSize: 24, paddingRight: 100 }}>Révision du jour</h2>
        <p style={{ color: 'var(--ink2)', margin: '6px 0 24px', paddingRight: 100 }}>{due} carte{due > 1 ? 's' : ''} · environ {min} min</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Ring pct={pct} /><Btn onClick={() => nav.push('Revision')}>Commencer la révision</Btn>
        </div>
      </div>
    )
  } else {
    hero = <PandaCard text="Tu as terminé tes révisions pour aujourd’hui !" />
  }

  return (
    <main className="page">
      <TabHeader title="Accueil" sub={longDate()} />
      {hero}
      <StreakCard streak={streak(days)} week={weekDone(days)} todayIndex={weekIndex()} style={{ marginTop: 16 }} />
      <button type="button" onClick={() => nav.push('NouveauMot')} className="card"
        style={{ marginTop: 16, width: '100%', padding: 16, display: 'flex', alignItems: 'center', gap: 16, textAlign: 'left' }}>
        <span style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--t50)', color: 'var(--navy)', display: 'grid', placeItems: 'center' }}><Search size={22} /></span>
        <b style={{ flex: 1, fontWeight: 600 }}>Chercher un nouveau mot</b>
        <span style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--navy)', color: '#fff', display: 'grid', placeItems: 'center' }}><ArrowRight size={18} /></span>
      </button>
      <Card style={{ marginTop: 16 }}>
        <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--muted)', marginBottom: 2 }}>Le mot du jour</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="title" style={{ fontSize: 30, lineHeight: 1.15, color: 'var(--blue)' }}>{motDuJour.fr}</div>
          <SpeakBtn text={motDuJour.fr} />
        </div>
        {motDuJour.pos && <div style={{ marginTop: 4 }}><Pos>{motDuJour.pos}</Pos></div>}
        <div style={{ margin: '16px 0' }}><Translations pt={motDuJour.pt} en={motDuJour.en} size={16} /></div>
        <button type="button" className="btn" disabled={saved > 0} onClick={addMot}
          style={{ background: saved > 0 ? 'var(--t50)' : 'var(--navy)', color: saved > 0 ? 'var(--navy)' : '#fff', transition: 'background .35s, color .35s, transform .15s', cursor: saved > 0 ? 'default' : undefined }}>
          {saved > 0
            ? <><span key="ok" className={justAdded ? 'pop' : undefined} style={{ display: 'grid' }}><Check size={20} /></span>Dans tes cartes</>
            : <><Plus size={20} />Ajouter à mes cartes</>}
        </button>
      </Card>
    </main>
  )
}
