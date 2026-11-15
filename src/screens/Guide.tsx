import { useLayoutEffect, useState } from 'react'
import type { Tab } from '../nav'

// The guide walks through the five tabs: a spotlight on the tab, a card just above the tab bar.
const STEPS: { tab: Tab; title: string; text: string }[] = [
  { tab: 'Accueil', title: 'Ton QG', text: 'Tes révisions du jour, ta série de croissants et le mot du jour. Tout part d’ici.' },
  { tab: 'Lire', title: 'Du vrai français', text: 'Des posts et des articles en français. Maintiens un mot appuyé pour le traduire et le garder.' },
  { tab: 'Mots', title: 'Ta collection', text: 'Tous les mots que tu as gardés. Trie, filtre, retrouve-les en deux secondes.' },
  { tab: 'Cartes', title: 'Tes révisions', text: 'Quelques minutes par jour. Retourne la carte ou écris la réponse, comme tu préfères.' },
  { tab: 'Profil', title: 'Ton profil', text: 'Tes réglages de révision, ton rappel et tes sauvegardes.' },
]

export function Guide({ setTab, onClose }: { setTab: (t: Tab) => void; onClose: () => void }) {
  const [k, setK] = useState(0)
  const [spot, setSpot] = useState<{ x: number; y: number; w: number; h: number; appH: number } | null>(null)
  const step = STEPS[k]
  const last = k === STEPS.length - 1

  useLayoutEffect(() => { setTab(step.tab) }, [step.tab, setTab])
  useLayoutEffect(() => {
    // find where the tab sits on this phone
    const measure = () => {
      const app = document.querySelector('.app')?.getBoundingClientRect()
      const tab = document.querySelectorAll('.tabbar .tab')[k]?.getBoundingClientRect()
      if (app && tab) setSpot({ x: tab.left - app.left, y: tab.top - app.top, w: tab.width, h: tab.height, appH: app.height })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [k])
  if (!spot) return null
  const cardBottom = spot.appH - spot.y + 14

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 60 }} role="dialog" aria-label={`Guide, étape ${k + 1} sur 5`}>
      {/* the spotlight: a hole in the dark layer, sliding from tab to tab */}
      <div aria-hidden="true" style={{ position: 'absolute', left: spot.x, top: spot.y, width: spot.w, height: spot.h, borderRadius: 18,
        boxShadow: '0 0 0 3px rgba(255,255,255,.95), 0 0 0 2000px rgba(14,22,60,.6)', transition: 'left .34s var(--ease)', pointerEvents: 'none' }} />
      <span aria-hidden="true" style={{ position: 'absolute', left: spot.x + spot.w / 2 - 8, bottom: cardBottom - 6, width: 16, height: 16, background: '#fff', transform: 'rotate(45deg)', borderRadius: '0 0 3px 0', transition: 'left .34s var(--ease)', zIndex: 1 }} />
      <div key={k} className="an-up" style={{ animationDuration: '.35s', position: 'absolute', left: 20, right: 20, bottom: cardBottom, background: '#fff', borderRadius: 22, padding: '18px 18px 14px', boxShadow: '0 12px 32px rgba(14,22,60,.18)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 className="h2" style={{ fontSize: 19, flex: 1 }}>{step.title}</h2>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>{k + 1}/5</span>
        </div>
        <p className="ink2" style={{ fontSize: 15, marginTop: 6 }}>{step.text}</p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}>
          {last ? <span /> : <button type="button" onClick={onClose} style={{ height: 44, fontSize: 15, fontWeight: 600, color: 'var(--ink2)' }}>Passer</button>}
          <button type="button" onClick={() => (last ? onClose() : setK(k + 1))}
            style={{ height: 44, padding: '0 20px', borderRadius: 999, background: 'var(--navy)', color: '#fff', fontSize: 15, fontWeight: 600 }}>{last ? 'C’est parti' : 'Suivant'}</button>
        </div>
      </div>
    </div>
  )
}
