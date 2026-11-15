import { BookA, BookOpen, Copy, House, UserRound, type LucideIcon } from 'lucide-react'
import type { Tab } from '../nav'

const TABS: [Tab, LucideIcon][] = [['Accueil', House], ['Lire', BookOpen], ['Mots', BookA], ['Cartes', Copy], ['Profil', UserRound]]

export function TabBar({ active, onChange, due }: { active: Tab; onChange: (t: Tab) => void; due: number }) {
  return (
    <nav className="tabbar" aria-label="Navigation">
      {TABS.map(([name, Icon]) => (
        <button key={name} type="button" className={`tab ${active === name ? 'on' : ''}`} aria-current={active === name ? 'page' : undefined} onClick={() => onChange(name)}>
          <Icon size={22} strokeWidth={1.8} />{name}
          {name === 'Cartes' && due > 0 && <span className="badge">{due > 99 ? '99+' : due}</span>}
        </button>
      ))}
    </nav>
  )
}
