import { useEffect, useState } from 'react'
import { NavProvider, useNav, type Route } from './nav'
import { ensureStarterPacks, getSettings, keepDataSafe } from './db'
import { syncReminder } from './reminders'
import { clearDemo } from './demo'
import { TabBar } from './ui/TabBar'
import { useQueue } from './queue'
import { Onboarding } from './screens/Onboarding'
import { Accueil } from './screens/Accueil'
import { SoonPage } from './screens/Soon'
import { Mots, MotsFab } from './screens/Mots'
import { Cartes, ChoisirMots, MonPack, TousLesPacks } from './screens/Cartes'
import { Revision, type SessionResult } from './screens/Revision'
import { FinDeSession } from './screens/FinDeSession'
import { Profil } from './screens/Profil'
import { Guide } from './screens/Guide'
import { NouveauMot } from './screens/NouveauMot'
import { ArticlePage, Lire, PostPage } from './screens/Lire'
import type { Article } from './news'

function renderRoute(r: Route) {
  switch (r.name) {
    case 'Revision': return <Revision packId={r.props?.packId as string | undefined} />
    case 'FinDeSession': return <FinDeSession res={r.props!.res as SessionResult} />
    case 'NouveauMot': return <NouveauMot initial={r.props?.q as string | undefined} />
    case 'TousLesPacks': return <TousLesPacks />
    case 'Post': return <PostPage uri={r.props!.uri as string} />
    case 'Article': return <ArticlePage a={r.props!.a as Article} />
    case 'MonPack': return <MonPack packId={r.props!.packId as string} />
    case 'ChoisirMots': return <ChoisirMots packId={r.props!.packId as string} />
    default: return <SoonPage title={r.name} />
  }
}

function Shell({ overlays, firstRun }: { overlays: React.ReactNode; firstRun: boolean }) {
  const nav = useNav()
  // the guide runs once, right after onboarding
  useEffect(() => { if (firstRun) nav.setGuide(true) }, [firstRun]) // eslint-disable-line react-hooks/exhaustive-deps
  const q = useQueue()
  let content
  switch (nav.tab) {
    case 'Accueil': content = <Accueil />; break
    case 'Lire': content = <Lire />; break
    case 'Mots': content = <Mots />; break
    case 'Cartes': content = <Cartes />; break
    case 'Profil': content = <Profil />; break
  }
  return (
    <>
      <div className="layer" key={nav.tab}>{content}</div>
      {nav.tab === 'Mots' && <MotsFab />}
      {!nav.tabsHidden && <TabBar active={nav.tab} onChange={nav.setTab} due={q?.total ?? 0} />}
      {nav.guide && <Guide setTab={nav.setTab} onClose={() => { nav.setGuide(false); nav.setTab('Accueil') }} />}
      {overlays}
    </>
  )
}

export default function App() {
  const [ready, setReady] = useState<null | boolean>(null)
  const [firstRun, setFirstRun] = useState(false)
  useEffect(() => { ensureStarterPacks().then(clearDemo).then(getSettings).then(s => setReady(s.onboarded)); keepDataSafe(); syncReminder() }, [])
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
        ? <NavProvider renderRoute={renderRoute}>{overlays => <Shell overlays={overlays} firstRun={firstRun} />}</NavProvider>
        : <Onboarding onDone={() => { setFirstRun(true); setReady(true) }} />}
    </div>
  )
}
