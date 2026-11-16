import { useLiveQuery } from 'dexie-react-hooks'
import { X } from 'lucide-react'
import panda from '../assets/panda.svg'
import { db } from '../db'
import { streak, weekDone, weekIndex } from '../dates'
import { useNav } from '../nav'
import { Btn, Card, RoundBtn, StreakCard } from '../ui/kit'
import { RATINGS } from '../srs'
import type { SessionResult } from './Revision'

// "Nickel." Groups appear one after the other: panda and title, streak, breakdown, buttons
export function FinDeSession({ res }: { res: SessionResult }) {
  const nav = useNav()
  const days = useLiveQuery(() => db.days.toArray(), [])
  if (!days) return null
  const toCards = () => nav.setTab('Cartes')
  const newWords = () => { nav.setTab('Cartes'); nav.push('TousLesPacks') }
  return (
    <main style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--top) 20px calc(96px + var(--bottom))' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -8 }}><RoundBtn label="Fermer" icon={X} onClick={res.practice ? nav.pop : toCards} /></div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
        <img className="an-drop" src={panda} alt="Gaston" style={{ width: 140, alignSelf: 'center', marginBottom: 12 }} />
        <h1 className="h1 an-pop">Nickel.</h1>
        {(!res.practice || res.finishedDay) && (
          <div className="an-up" style={{ animationDelay: '1s' }}>
            <StreakCard streak={streak(days)} week={weekDone(days)} todayIndex={weekIndex()} celebrate={res.finishedDay} style={{ marginTop: 28, textAlign: 'left' }} />
          </div>
        )}
        <div className="an-up" style={{ animationDelay: res.practice ? '1s' : '2.5s' }}>
          <Card style={{ margin: `${res.practice ? 28 : 16}px 0 32px` }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)' }}>
              {RATINGS.map((r, i) => (
                <div key={r.grade} style={{ textAlign: 'center', borderLeft: i ? '1px solid var(--line)' : undefined }}>
                  <b className="title" style={{ fontSize: 22, color: r.color }}>{res.counts[r.grade] ?? 0}</b>
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>{r.label}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="an-up" style={{ animationDelay: res.practice ? '1.8s' : '3.3s' }}>
          {res.practice
            ? <Btn onClick={nav.pop}>Retour au pack</Btn>
            : <><Btn onClick={newWords}>Trouver de nouveaux mots</Btn><Btn kind="secondary" style={{ marginTop: 12 }} onClick={toCards}>Retour aux cartes</Btn></>}
        </div>
      </div>
    </main>
  )
}
