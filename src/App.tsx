import { useEffect, useRef, useState } from 'react'
import { repairCards } from './examples'
import type { Tab } from './nav'
import { NavProvider, useNav, type Route } from './nav'
import { ensureStarterPacks, getSettings, keepDataSafe, migratePace } from './db'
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

const TABS: Tab[] = ['Accueil', 'Lire', 'Mots', 'Cartes', 'Profil']
function tabContent(t: Tab) {
  switch (t) {
    case 'Accueil': return <Accueil />
    case 'Lire': return <Lire />
    case 'Mots': return <Mots />
    case 'Cartes': return <Cartes />
    case 'Profil': return <Profil />
  }
}

function Shell({ overlays, firstRun }: { overlays: React.ReactNode; firstRun: boolean }) {
  const nav = useNav()
  // the guide runs once, right after onboarding
  useEffect(() => { if (firstRun) nav.setGuide(true) }, [firstRun]) // eslint-disable-line react-hooks/exhaustive-deps
  const q = useQueue()
  // tabs stay mounted once visited, so switching back shows them at once, already filled
  const seen = useRef(new Set<Tab>())
  seen.current.add(nav.tab)
  const covered = nav.stack.some(r => !r.leaving)
  return (
    <>
      {TABS.filter(t => seen.current.has(t)).map(t => (
        <div key={t} className={`layer tab-layer ${covered ? 'under' : ''}`} style={t === nav.tab ? undefined : { display: 'none' }}>{tabContent(t)}</div>
      ))}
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
  useEffect(() => { ensureStarterPacks().then(clearDemo).then(migratePace).then(getSettings).then(s => setReady(s.onboarded)).then(repairCards); keepDataSafe(); syncReminder() }, [])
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
