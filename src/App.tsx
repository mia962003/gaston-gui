import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { NavProvider, useNav, type Route } from './nav'
import { db, ensureStarterPacks, getSettings, keepDataSafe } from './db'
import { TabBar } from './ui/TabBar'
import { Onboarding } from './screens/Onboarding'
import { Accueil } from './screens/Accueil'
import { SoonPage, SoonTab } from './screens/Soon'
import { Mots, MotsFab } from './screens/Mots'

function renderRoute(r: Route) {
  switch (r.name) {
    case 'Revision': return <SoonPage title="Révision" />
    case 'NouveauMot': return <SoonPage title="Nouveau mot" />
    default: return <SoonPage title={r.name} />
  }
}

function Shell({ overlays }: { overlays: React.ReactNode }) {
  const nav = useNav()
  const due = useLiveQuery(() => db.words.where('due').belowOrEqual(Date.now()).count(), [], 0)
  let content
  switch (nav.tab) {
    case 'Accueil': content = <Accueil />; break
    case 'Lire': content = <SoonTab title="Lire" sub="Des posts et des articles en français" />; break
    case 'Mots': content = <Mots />; break
    case 'Cartes': content = <SoonTab title="Cartes" />; break
    case 'Profil': content = <SoonTab title="Profil" />; break
  }
  return (
    <>
      <div className="layer" key={nav.tab}>{content}</div>
      {nav.tab === 'Mots' && <MotsFab />}
      <TabBar active={nav.tab} onChange={nav.setTab} due={due} />
      {overlays}
    </>
  )
}

export default function App() {
  const [ready, setReady] = useState<null | boolean>(null)
  useEffect(() => { ensureStarterPacks().then(getSettings).then(s => setReady(s.onboarded)); keepDataSafe() }, [])
  // When the iPhone keyboard opens, shrink the app to the visible area so sheets stay above the keyboard
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const fit = () => { document.documentElement.style.setProperty('--vvh', `${vv.height}px`); window.scrollTo(0, 0) }
    fit(); vv.addEventListener('resize', fit)
    return () => vv.removeEventListener('resize', fit)
  }, [])
  if (ready === null) return <div className="app" />
  return (
    <div className="app">
      {ready
        ? <NavProvider renderRoute={renderRoute}>{overlays => <Shell overlays={overlays} />}</NavProvider>
        : <Onboarding onDone={() => setReady(true)} />}
    </div>
  )
}
