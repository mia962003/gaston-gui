import { BookA, BookOpen, Copy, House, UserRound, type LucideIcon } from 'lucide-react'
import type { Tab } from '../nav'

const TABS: [Tab, LucideIcon][] = [['Accueil', House], ['Lire', BookOpen], ['Mots', BookA], ['Cartes', Copy], ['Profil', UserRound]]

export function TabBar({ active, onChange, due }: { active: Tab; onChange: (t: Tab) => void; due: number }) {
  return (
    <nav className="tabbar" aria-label="Navigation">
      <span className="tab-pill" aria-hidden="true" style={{ transform: `translateX(${TABS.findIndex(([n]) => n === active) * 100}%)` }} />
      {TABS.map(([name, Icon]) => (
        <button key={name} type="button" className={`tab ${active === name ? 'on' : ''}`} aria-current={active === name ? 'page' : undefined} onClick={() => onChange(name)}>
          <Icon size={21} strokeWidth={active === name ? 2.2 : 1.7} />{name}
          {name === 'Cartes' && due > 0 && <span className="badge"><span>{due > 99 ? '99+' : due}</span></span>}
        </button>
      ))}
    </nav>
  )
}
