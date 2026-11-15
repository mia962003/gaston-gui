import { useEffect, useState } from 'react'
import { NavProvider, useNav, type Route } from './nav'
import { ensureStarterPacks, getSettings, keepDataSafe } from './db'
import { TabBar } from './ui/TabBar'
import { useQueue } from './queue'
import { Onboarding } from './screens/Onboarding'
import { Accueil } from './screens/Accueil'
import { SoonPage, SoonTab } from './screens/Soon'
import { Mots, MotsFab } from './screens/Mots'
import { Cartes, ChoisirMots, MonPack, TousLesPacks } from './screens/Cartes'
import { Revision, type SessionResult } from './screens/Revision'
import { FinDeSession } from './screens/FinDeSession'
import { Profil } from './screens/Profil'

function renderRoute(r: Route) {
  switch (r.name) {
    case 'Revision': return <Revision packId={r.props?.packId as string | undefined} />
    case 'FinDeSession': return <FinDeSession res={r.props!.res as SessionResult} />
    case 'NouveauMot': return <SoonPage title="Nouveau mot" />
    case 'TousLesPacks': return <TousLesPacks />
    case 'MonPack': return <MonPack packId={r.props!.packId as string} />
    case 'ChoisirMots': return <ChoisirMots packId={r.props!.packId as string} />
    default: return <SoonPage title={r.name} />
  }
}

function Shell({ overlays }: { overlays: React.ReactNode }) {
  const nav = useNav()
  const q = useQueue()
  let content
  switch (nav.tab) {
    case 'Accueil': content = <Accueil />; break
    case 'Lire': content = <SoonTab title="Lire" sub="Des posts et des articles en français" />; break
    case 'Mots': content = <Mots />; break
    case 'Cartes': content = <Cartes />; break
    case 'Profil': content = <Profil />; break
  }
  return (
    <>
      <div className="layer" key={nav.tab}>{content}</div>
      {nav.tab === 'Mots' && <MotsFab />}
      {!nav.tabsHidden && <TabBar active={nav.tab} onChange={nav.setTab} due={q?.total ?? 0} />}
      {overlays}
    </>
  )
}

export default function App() {
  const [ready, setReady] = useState<null | boolean>(null)
  useEffect(() => { ensureStarterPacks().then(getSettings).then(s => setReady(s.onboarded)); keepDataSafe() }, [])
  // The keyboard covers the page (nothing resizes). When it closes, put the page back where it was.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    let last = vv.height
    const onResize = () => { if (vv.height > last) window.scrollTo(0, 0); last = vv.height }
    vv.addEventListener('resize', onResize)
    return () => vv.removeEventListener('resize', onResize)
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
