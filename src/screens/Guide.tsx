import { useEffect, useLayoutEffect, useState } from 'react'
import { Eye } from 'lucide-react'
import type { Tab } from '../nav'
import { clearDemo, seedDemo } from '../demo'

// The guide walks through the app over example content. Most steps light up a tab (card just above
// the tab bar); the cards and packs steps light up a part of the Cartes page (card just below it).
const STEPS: { tab: Tab; title: string; text: string; target?: string }[] = [
  { tab: 'Accueil', title: 'Ton QG', text: 'Tes révisions du jour, ta série de croissants et le mot du jour. Tout part d’ici.' },
  { tab: 'Lire', title: 'Du vrai français', text: 'Des posts et des articles en français. Maintiens un mot appuyé pour le traduire et le garder.' },
  { tab: 'Mots', title: 'Ta collection', text: 'Tous les mots que tu as gardés. Trie, filtre, retrouve-les en deux secondes.' },
  { tab: 'Cartes', title: 'Une carte par mot', target: 'stack', text: 'Chaque mot gardé devient une carte : le français d’un côté, la traduction de l’autre. Gaston te la remontre juste avant que tu l’oublies.' },
  { tab: 'Cartes', title: 'Les packs', target: 'packs', text: 'Les packs rangent tes cartes par thème. Gaston en range certaines pour toi, et tu peux créer les tiens. Révise tout, ou un pack à la fois.' },
  { tab: 'Profil', title: 'Ton profil', text: 'Tes réglages de révision, ton rappel et tes sauvegardes.' },
]
const TAB_INDEX: Record<Tab, number> = { Accueil: 0, Lire: 1, Mots: 2, Cartes: 3, Profil: 4 }
const N = STEPS.length

type Spot = { x: number; y: number; w: number; h: number; r: number; appH: number; below: boolean }

export function Guide({ setTab, onClose }: { setTab: (t: Tab) => void; onClose: () => void }) {
  const [k, setK] = useState(0)
  const [ready, setReady] = useState(false)
  const [spot, setSpot] = useState<Spot | null>(null)
  const step = STEPS[k]
  const last = k === N - 1

  // example words, packs and streak for the visit; gone when it ends
  useEffect(() => {
    seedDemo().finally(() => setReady(true))
    return () => { clearDemo() }
  }, [])

  useLayoutEffect(() => { setTab(step.tab) }, [step.tab, setTab])
  useLayoutEffect(() => {
    if (!ready) return
    let tries = 0, raf = 0
    const measure = () => {
      const app = document.querySelector('.app')?.getBoundingClientRect()
      if (!app) return
      if (step.target) {
        const el = document.querySelector(`[data-guide="${step.target}"]`)
        if (!el) { if (tries++ < 30) raf = requestAnimationFrame(measure); return }
        // bring it near the top of the page, leaving room for the card below
        const layer = el.closest('.layer')
        if (layer) {
          const top = el.getBoundingClientRect().top - app.top + layer.scrollTop
          layer.scrollTop = Math.max(0, top - (step.target === 'packs' ? 92 : 140))
        }
        const r = el.getBoundingClientRect(), pad = step.target === 'packs' ? 8 : 18
        setSpot({ x: r.left - app.left - pad, y: r.top - app.top - pad, w: r.width + pad * 2, h: r.height + pad * 2, r: 30, appH: app.height, below: true })
      } else {
        document.querySelectorAll('.layer').forEach(l => { l.scrollTop = 0 })
        const tab = document.querySelectorAll('.tabbar .tab')[TAB_INDEX[step.tab]]?.getBoundingClientRect()
        if (tab) setSpot({ x: tab.left - app.left, y: tab.top - app.top, w: tab.width, h: tab.height, r: 18, appH: app.height, below: false })
      }
    }
    raf = requestAnimationFrame(measure)
    window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', measure) }
  }, [k, ready, step.target, step.tab])
  if (!spot) return <div style={{ position: 'absolute', inset: 0, zIndex: 60 }} />

  const cardPos = spot.below ? { top: spot.y + spot.h + 16 } : { bottom: spot.appH - spot.y + 14 }
  const arrow = spot.below
    ? { top: spot.y + spot.h + 8, borderRadius: '3px 0 0 0' }
    : { bottom: spot.appH - spot.y + 8, borderRadius: '0 0 3px 0' }
  const move = 'left .34s var(--ease), top .34s var(--ease), width .34s var(--ease), height .34s var(--ease), bottom .34s var(--ease)'

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 60 }} role="dialog" aria-label={`Guide, étape ${k + 1} sur ${N}`}>
      {/* the spotlight: a hole in the dark layer, moving from place to place */}
      <div aria-hidden="true" style={{ position: 'absolute', left: spot.x, top: spot.y, width: spot.w, height: spot.h, borderRadius: spot.r,
        boxShadow: '0 0 0 3px rgba(255,255,255,.95), 0 0 0 2000px rgba(14,22,60,.6)', transition: move, pointerEvents: 'none' }} />
      <span aria-hidden="true" style={{ position: 'absolute', left: spot.x + spot.w / 2 - 8, ...arrow, width: 16, height: 16, background: '#fff', transform: 'rotate(45deg)', zIndex: 1 }} />
      <div key={k} className="an-up" style={{ animationDuration: '.35s', position: 'absolute', left: 20, right: 20, ...cardPos, background: '#fff', borderRadius: 22, padding: '18px 18px 14px', boxShadow: '0 12px 32px rgba(14,22,60,.18)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 className="h2" style={{ fontSize: 19, flex: 1 }}>{step.title}</h2>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>{k + 1}/{N}</span>
        </div>
        <p className="ink2" style={{ fontSize: 15, marginTop: 6 }}>{step.text}</p>
        {k === 0 && <p style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--muted)', marginTop: 10 }}><Eye size={14} />Pendant la visite, les mots sont des exemples.</p>}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}>
          {last ? <span /> : <button type="button" onClick={onClose} style={{ height: 44, fontSize: 15, fontWeight: 600, color: 'var(--ink2)' }}>Passer</button>}
          <button type="button" onClick={() => (last ? onClose() : setK(k + 1))}
            style={{ height: 48, padding: '0 20px', borderRadius: 999, background: 'var(--navy)', color: '#fff', fontSize: 15, fontWeight: 600 }}>{last ? 'C’est parti' : 'Suivant'}</button>
        </div>
      </div>
    </div>
  )
}
