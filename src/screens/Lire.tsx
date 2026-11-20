import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Ellipsis, ExternalLink, Info, ListFilter, Newspaper, RefreshCw, RotateCw, Users, WifiOff } from 'lucide-react'
import { db } from '../db'
import { SheetFrame, useNav } from '../nav'
import { Btn, Card, CheckBox, SubHeader, Switch } from '../ui/kit'
import { PressText } from '../ui/PressText'
import { ago, cachedFeed, fetchFeed, fetchThread, getLists, removeAccount, saveLists, syncAccounts, type Account, type Post, shortHandle } from '../bsky'
import { sinceTwoAm } from '../dates'
import { Tag } from '../ui/Tag'
import { ALL_THEMES, DEFAULT_SOURCES, SOURCES, isFull, loadFullArticles, markFull, cachedNews, fetchNews, getNewsPrefs, saveNewsPrefs, type Article, type NewsPrefs } from '../news'

type Seg = 'Posts' | 'Actus'
let lastSeg: Seg = 'Posts'
let memFeed: { posts: Post[]; at: number } | null = null
const FRESH_MS = 10 * 60_000

const COLORS = ['#E5484D', '#2F5BEA', '#7A5AE0', '#1F9D6B', '#D9831A', '#C2408E', '#1A8AA6']
function Avatar({ name, src, did, size = 40 }: { name: string; src?: string; did: string; size?: number }) {
  if (src) return <img src={src} alt="" style={{ width: size, height: size, borderRadius: 999, objectFit: 'cover', flex: 'none' }} />
  const c = COLORS[[...did].reduce((h, ch) => (h + ch.charCodeAt(0)) % COLORS.length, 0)]
  return <span className="title" style={{ width: size, height: size, borderRadius: 999, background: c, color: '#fff', display: 'grid', placeItems: 'center', flex: 'none', fontSize: size * .45 }}>{name.charAt(0).toUpperCase()}</span>
}

function Segmented({ value, onChange }: { value: Seg; onChange: (s: Seg) => void }) {
  return (
    <div role="tablist" style={{ position: 'relative', display: 'grid', gridTemplateColumns: '1fr 1fr', padding: 4, borderRadius: 16, background: 'var(--t100)', marginBottom: 20 }}>
      <span aria-hidden="true" style={{ position: 'absolute', top: 4, bottom: 4, left: 4, width: 'calc(50% - 4px)', borderRadius: 12, background: '#fff', boxShadow: '0 1px 3px rgba(25,51,158,.1)', transform: value === 'Actus' ? 'translateX(100%)' : 'none', transition: 'transform .3s var(--ease)' }} />
      {(['Posts', 'Actus'] as Seg[]).map(s => (
        <button key={s} type="button" role="tab" aria-selected={value === s} onClick={() => onChange(s)}
          style={{ position: 'relative', height: 40, borderRadius: 12, fontSize: 15, fontWeight: 600, color: value === s ? 'var(--ink)' : 'var(--muted)', transition: 'color .2s' }}>{s}</button>
      ))}
    </div>
  )
}

function Tip() {
  const seen = useLiveQuery(async () => !!(await db.kv.get('tipLire')), [])
  if (seen !== false) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#E8EEFF', borderRadius: 16, padding: '14px 24px 14px 16px', marginBottom: 20, fontSize: 15, color: 'var(--ink2)' }}>
      <Info size={20} color="var(--navy)" style={{ flex: 'none' }} />
      <span style={{ flex: 1 }}>Maintiens un mot appuyé pour voir sa traduction et l’ajouter à tes cartes.</span>
      <button type="button" onClick={() => db.kv.put({ key: 'tipLire', value: true })} style={{ fontWeight: 600, color: 'var(--navy)', fontSize: 15 }}>OK</button>
    </div>
  )
}

function BarRow({ left, right }: { left: string; right?: ReactNode }) {
  return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}><span style={{ color: 'var(--muted)', fontSize: 15 }}>{left}</span>{right}</div>
}
const ghost = (label: string, onClick: () => void) => (
  <button type="button" onClick={onClick} style={{ height: 40, padding: '0 14px', borderRadius: 12, background: '#fff', boxShadow: 'inset 0 0 0 1px var(--line)', display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 600, color: 'var(--ink2)' }}>
    <ListFilter size={18} />{label}
  </button>
)

function Empty({ icon, title, text, cta }: { icon: ReactNode; title: string; text: string; cta?: ReactNode }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '24px 12px 0' }}>
      <span style={{ width: 72, height: 72, borderRadius: 999, background: 'var(--t100)', color: 'var(--navy)', display: 'grid', placeItems: 'center', marginBottom: 20 }}>{icon}</span>
      <h2 className="h2">{title}</h2>
      <p className="ink2" style={{ marginTop: 8, maxWidth: 290 }}>{text}</p>
      {cta && <div style={{ marginTop: 24, width: '100%' }}>{cta}</div>}
    </div>
  )
}

function QuoteBox({ q }: { q: NonNullable<Post['quote']> }) {
  // quoted posts can be read but not opened
  return (
    <div style={{ marginTop: 12, borderRadius: 14, background: 'var(--bg)', padding: '10px 14px' }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink2)' }}>{q.name} <span style={{ fontWeight: 400, color: 'var(--muted)' }}>@{shortHandle(q.handle)}</span></span>
      <PressText text={q.text} style={{ fontSize: 15, lineHeight: 1.55, marginTop: 4, color: 'var(--ink2)' }} />
    </div>
  )
}

export function PostCard({ p, onOpen, mt = 16, showMenu = true }: { p: Post; onOpen?: () => void; mt?: number; showMenu?: boolean }) {
  const nav = useNav()
  return (
    <div role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined} onClick={onOpen} style={{ cursor: onOpen ? 'pointer' : undefined }}>
    <Card style={{ marginTop: mt }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <Avatar name={p.name} src={p.avatar} did={p.did} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontWeight: 600, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</b>
          <span style={{ display: 'block', fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>@{shortHandle(p.handle)} · {ago(p.createdAt)}</span>
        </div>
        {showMenu && <button type="button" aria-label="Options du compte" onClick={e => { e.stopPropagation(); nav.openSheet(<RemoveAccount did={p.did} name={p.name} avatar={p.avatar} />) }}
          style={{ width: 36, height: 36, margin: '-6px -8px 0 0', borderRadius: 999, display: 'grid', placeItems: 'center', flex: 'none', color: 'var(--muted)' }}><Ellipsis size={20} /></button>}
      </div>
      {p.text && <PressText text={p.text} />}
      {p.images.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: p.images.length > 1 ? '1fr 1fr' : '1fr', gap: 6, marginTop: 12 }}>
          {p.images.slice(0, 4).map(src => <img key={src} src={src} alt="" loading="lazy" style={{ width: '100%', aspectRatio: p.images.length > 1 ? '1' : '16/10', objectFit: 'cover', borderRadius: 14, background: 'var(--grey)' }} />)}
        </div>
      )}
      {p.quote && <QuoteBox q={p.quote} />}
      {p.link && (
        <a href={p.link.uri} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--navy)', fontWeight: 600, textDecoration: 'none' }}>
          <ExternalLink size={16} style={{ flex: 'none' }} /><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.link.title}</span>
        </a>
      )}
      {p.replies > 0 && onOpen && (
        <p style={{ marginTop: 12, fontSize: 13, fontWeight: 500, color: 'var(--muted)' }}>{p.replies} réponse{p.replies > 1 ? 's' : ''}</p>
      )}
    </Card>
    </div>
  )
}

/* ---------- sheets ---------- */

function RemoveAccount({ did, name, avatar }: { did: string; name: string; avatar?: string }) {
  const nav = useNav()
  const go = async () => {
    await removeAccount(did)
    if (memFeed) memFeed = { ...memFeed, posts: memFeed.posts.filter(p => p.did !== did) }
    nav.closeSheet(); nav.toast('Ce compte a été retiré de ton fil.')
    window.dispatchEvent(new Event('gaston:feed'))
  }
  return (
    <SheetFrame footer={<><Btn kind="danger" onClick={go}>Retirer de mon fil</Btn><Btn kind="secondary" style={{ marginTop: 12 }} onClick={nav.closeSheet}>Annuler</Btn></>}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><Avatar name={name} src={avatar} did={did} size={64} /></div>
        <h2 className="title" style={{ fontSize: 20, lineHeight: 1.2, marginTop: 16 }}>Retirer {name} de ton fil&nbsp;?</h2>
        <p className="ink2" style={{ marginTop: 8 }}>Tu ne verras plus ses posts dans Gaston. La synchronisation ne le remettra pas.</p>
      </div>
    </SheetFrame>
  )
}

function FilterPosts({ onApply }: { onApply: () => void }) {
  const nav = useNav()
  const [lists, setLists] = useState<Awaited<ReturnType<typeof getLists>> | null>(null)
  const [syncing, setSyncing] = useState(false)
  useEffect(() => { getLists().then(setLists) }, [])
  if (!lists) return null
  const toggle = (did: string) => setLists(l => l && ({ ...l, accounts: l.accounts.map(a => a.did === did ? { ...a, on: !a.on } : a) }))
  const sync = async () => {
    setSyncing(true)
    try {
      await saveLists({ accounts: lists.accounts })
      const before = new Set(lists.accounts.map(a => a.did))
      const accounts = await syncAccounts()
      const added = accounts.filter(a => !before.has(a.did)).length
      setLists(l => l && ({ ...l, accounts, syncedAt: Date.now() }))
      nav.toast(added ? `La liste est à jour\u00a0: ${added} nouveau${added > 1 ? 'x' : ''} compte${added > 1 ? 's' : ''}.` : 'La liste est à jour.')
    }
    catch { nav.toast('La synchronisation n’a pas marché. Vérifie ta connexion.') }
    setSyncing(false)
  }
  const since = lists.syncedAt ? ago(new Date(lists.syncedAt).toISOString()) : null
  return (
    <SheetFrame title="Filtrer les posts" footer={<Btn onClick={async () => { await saveLists({ accounts: lists.accounts, replies: lists.replies }); onApply() }}>Afficher les résultats</Btn>}>
      <div style={{ paddingBottom: 22 }}>
        <h3 style={{ fontSize: 17, fontWeight: 700 }}>Comptes suivis</h3>
        <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>Seulement leurs posts, sans les republications.</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--t50)', borderRadius: 16, padding: '12px 12px 12px 14px', margin: '10px 0 8px' }}>
          <RefreshCw size={20} color="var(--navy)" className={syncing ? 'spin' : undefined} />
          <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block', fontWeight: 600, fontSize: 15 }}>Comptes de Mia</b>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>{since ? (since.endsWith('min') || since.endsWith('h') ? `Synchronisé il y a ${since}` : since === 'hier' ? 'Synchronisé hier' : `Synchronisé il y a ${since.replace(' j', ' jours')}`) : 'Jamais synchronisé'}</span></span>
          <button type="button" onClick={sync} disabled={syncing} style={{ height: 36, padding: '0 12px', borderRadius: 999, background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--navy)', color: 'var(--navy)', fontSize: 14, fontWeight: 600 }}>Synchroniser</button>
        </div>
        {lists.accounts.map((a: Account, i) => (
          <div key={a.did} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '1px solid var(--line)' : undefined }}>
            <Avatar name={a.name} src={a.avatar} did={a.did} />
            <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block', fontWeight: 600, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</b>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>@{shortHandle(a.handle)}</span></span>
            <Switch label={a.name} on={a.on} onChange={() => toggle(a.did)} />
          </div>
        ))}
      </div>
      <div style={{ padding: '22px 0', borderTop: '1px solid var(--line)' }}>
        <h3 style={{ fontSize: 17, fontWeight: 700 }}>Afficher aussi</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 0', marginTop: 10 }}>
          <span style={{ flex: 1, fontWeight: 500 }}>Les réponses</span>
          <Switch label="Les réponses" on={lists.replies} onChange={v => setLists(l => l && ({ ...l, replies: v }))} />
        </div>
      </div>
    </SheetFrame>
  )
}

/* ---------- Lire ---------- */

type State = { kind: 'loading' } | { kind: 'empty' } | { kind: 'offline' } | { kind: 'ok'; posts: Post[] }

function NewsSkeleton({ filter }: { filter?: ReactNode }) {
  const bar = (w: string, h: number, mt: number) => <div className="pulse" style={{ height: h, width: w, marginTop: mt, background: '#E3E8F4', borderRadius: 8 }} />
  return <>
    <BarRow left="Chargement…" right={filter} />
    {[0, 1, 2].map(i => (
      <Card key={i} style={{ marginTop: i ? 16 : 0 }}>
        <div className="pulse" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ width: 22, height: 22, borderRadius: 7, background: '#E3E8F4' }} />{bar('35%', 10, 0)}</div>
        {bar('90%', 16, 14)}{bar('60%', 16, 8)}
        {bar('100%', 11, 14)}{bar('100%', 11, 8)}{bar('70%', 11, 8)}
        <div className="pulse" style={{ display: 'flex', gap: 8, marginTop: 16 }}><span style={{ width: 56, height: 24, borderRadius: 6, background: '#E3E8F4' }} /><span style={{ width: 76, height: 24, borderRadius: 6, background: '#E3E8F4' }} /></div>
      </Card>
    ))}
  </>
}

function Skeleton({ filter }: { filter?: ReactNode }) {
  const bar = (w: string, h: number, mt: number) => <div className="pulse" style={{ height: h, width: w, marginTop: mt, background: '#E3E8F4', borderRadius: 8 }} />
  return <>
    <BarRow left="Chargement…" right={filter} />
    {[0, 1, 2].map(i => (
      <Card key={i} style={{ marginTop: i ? 16 : 0, padding: 18 }}>
        <div className="pulse" style={{ display: 'flex', gap: 12, alignItems: 'center' }}><span style={{ width: 40, height: 40, borderRadius: 999, background: '#E3E8F4' }} /><div style={{ flex: 1 }}>{bar('40%', 12, 0)}{bar('25%', 10, 8)}</div></div>
        {bar('100%', 12, 18)}{bar('100%', 12, 10)}{bar('60%', 12, 10)}
      </Card>
    ))}
  </>
}

const POSTS_PAGE = 20
const NEWS_PAGE = 10

function MoreBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return <div style={{ marginTop: 20 }}><Btn kind="secondary" onClick={onClick}>{label}</Btn></div>
}

function Posts({ tick, onDone }: { tick: number; onDone: () => void }) {
  const nav = useNav()
  const [state, setState] = useState<State>(memFeed ? { kind: 'ok', posts: memFeed.posts } : { kind: 'loading' })
  const [count, setCount] = useState(POSTS_PAGE)
  const [refreshing, setRefreshing] = useState(false)
  const load = useCallback(async (force = false) => {
    if (!force && memFeed && Date.now() - memFeed.at < FRESH_MS) { setState({ kind: 'ok', posts: memFeed.posts }); return }
    let lists = await getLists()
    if (!memFeed) { const c = await cachedFeed(); if (c?.length) setState({ kind: 'ok', posts: c }) }
    if (!navigator.onLine) { if (!memFeed && !(await cachedFeed())?.length) setState({ kind: 'offline' }); return }
    try {
      if (!lists.syncedAt) { await syncAccounts(); lists = await getLists() }
      if (!lists.accounts.length) { setState({ kind: 'empty' }); return }
      const posts = await fetchFeed(lists.accounts, lists.replies)
      memFeed = { posts, at: Date.now() }
      setState({ kind: 'ok', posts })
    } catch {
      const c = await cachedFeed()
      setState(c?.length ? { kind: 'ok', posts: c } : { kind: 'offline' })
    }
  }, [])
  useEffect(() => { load() }, [load])
  // refresh button: show the loading state, then say how it went
  useEffect(() => {
    if (!tick) return
    const before = new Set((memFeed?.posts ?? []).map(p => p.uri))
    const at = memFeed?.at
    setRefreshing(true)
    Promise.all([load(true), new Promise(r => setTimeout(r, 700))]).finally(() => {
      setRefreshing(false); setCount(POSTS_PAGE); onDone()
      if (!memFeed || memFeed.at === at) { nav.toast('Le fil n’a pas pu être actualisé. Vérifie ta connexion.'); return }
      const n = memFeed.posts.filter(p => !before.has(p.uri)).length
      nav.toast(n && before.size ? `${n} nouveau${n > 1 ? 'x' : ''} post${n > 1 ? 's' : ''}.` : 'Ton fil est à jour.')
    })
  }, [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => setState(s => (memFeed && s.kind === 'ok' ? { kind: 'ok', posts: memFeed.posts } : s)); window.addEventListener('gaston:feed', f); return () => window.removeEventListener('gaston:feed', f) }, [])

  const filter = ghost('Filtrer', () => nav.openSheet(<FilterPosts onApply={() => { nav.closeSheet(); memFeed = null; setState({ kind: 'loading' }); load(true) }} />))
  if (state.kind === 'loading' || refreshing) return <Skeleton filter={filter} />
  if (state.kind === 'empty') return <Empty icon={<Users size={32} />} title="Aucun compte suivi" text="Synchronise les comptes suivis par Mia pour remplir ton fil."
    cta={<Btn icon={RefreshCw} onClick={async () => { setState({ kind: 'loading' }); try { await syncAccounts() } catch { /* offline */ } load(true) }}>Synchroniser</Btn>} />
  if (state.kind === 'offline') return <Empty icon={<WifiOff size={32} />} title="Pas de connexion" text="Les posts arrivent dès que tu es de nouveau en ligne. Tes cartes, elles, marchent sans internet."
    cta={<Btn kind="secondary" icon={RotateCw} onClick={() => { setState({ kind: 'loading' }); load(true) }}>Réessayer</Btn>} />
  const today = state.posts.filter(p => sinceTwoAm(p.createdAt)).length
  return <>
    <BarRow left={`${today} post${today > 1 ? 's' : ''} aujourd’hui`} right={filter} />
    {state.posts.slice(0, count).map((p, i) => <PostCard key={p.uri} p={p} mt={i ? 16 : 0} onOpen={() => nav.push('Post', { uri: p.uri })} />)}
    {state.posts.length > count && <MoreBtn label="Voir plus de posts" onClick={() => setCount(c => c + POSTS_PAGE)} />}
  </>
}

export function Lire() {
  const [seg, setSeg] = useState<Seg>(lastSeg)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const change = (s: Seg) => { lastSeg = s; setSeg(s) }
  const refresh = () => { if (!busy) { setBusy(true); setTick(t => t + 1) } }
  return (
    <main style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 'var(--top) 20px calc(106px + var(--bottom))' }}>
      <header style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
          <h1 className="h1">Lire</h1>
          <button type="button" aria-label="Actualiser" onClick={refresh} className="round"><RefreshCw size={20} className={busy ? 'spin' : undefined} /></button>
        </div>
        <p className="muted" style={{ marginTop: -2 }}>Des posts et des articles en français</p>
      </header>
      <Segmented value={seg} onChange={change} />
      <Tip />
      {seg === 'Posts' ? <Posts tick={tick} onDone={() => setBusy(false)} /> : <Actus tick={tick} onDone={() => setBusy(false)} />}
    </main>
  )
}

/* ---------- Post et réponses ---------- */

export function PostPage({ uri }: { uri: string }) {
  const nav = useNav()
  const [data, setData] = useState<{ post: Post; replies: Post[] } | null | 'error'>(null)
  useEffect(() => { fetchThread(uri).then(setData).catch(() => setData('error')) }, [uri])
  return (
    <main className="page">
      <SubHeader title="Post" onBack={nav.pop} />
      {data === null && <p className="muted" style={{ textAlign: 'center', marginTop: 40 }}>Chargement…</p>}
      {data === 'error' && <p className="ink2" style={{ textAlign: 'center', marginTop: 40 }}>Ce post n’a pas pu être chargé. Vérifie ta connexion.</p>}
      {data && data !== 'error' && <>
        <PostCard p={data.post} mt={0} />
        {data.replies.length > 0 && <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--muted)', margin: '24px 0 0' }}>{data.replies.length} réponse{data.replies.length > 1 ? 's' : ''}</p>}
        {data.replies.map(r => <PostCard key={r.uri} p={r} mt={12} showMenu={false} />)}
      </>}
    </main>
  )
}

/* ---------- Actus ---------- */

let memNews: { list: Article[]; at: number } | null = null
const srcOf = (id: string) => SOURCES.find(s => s.id === id) ?? SOURCES[1]

function SourceLine({ a }: { a: Article }) {
  const s = srcOf(a.source)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>
      <span style={{ width: 22, height: 22, borderRadius: 7, background: s.color, color: '#fff', fontWeight: 700, fontSize: 12, display: 'grid', placeItems: 'center' }}>{s.letter}</span>
      {s.name} · {ago(a.date)}
    </div>
  )
}

function ArticleCard({ a, mt }: { a: Article; mt: number }) {
  const nav = useNav()
  return (
    <button type="button" onClick={() => nav.push('Article', { a })} className="card" style={{ marginTop: mt, width: '100%', textAlign: 'left', display: 'block' }}>
      <SourceLine a={a} />
      <h2 className="h2">{a.title}</h2>
      {a.summary && <p className="ink2" style={{ fontSize: 15, marginTop: 6, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{a.summary}</p>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
        {a.themes[0] && <Tag>{a.themes[0]}</Tag>}{isFull(a) && <Tag kind="soft">Article complet</Tag>}
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, color: 'var(--navy)', fontWeight: 600, fontSize: 15 }}>Tout lire <ArrowRight size={16} /></span>
      </div>
    </button>
  )
}

function FilterActus({ prefs, choices, onApply }: { prefs: NewsPrefs; choices: string[]; onApply: (p: NewsPrefs) => void }) {
  const [p, setP] = useState(prefs)
  const toggleTheme = (t: string) => setP(x => ({ ...x, themes: x.themes.includes(t) ? x.themes.filter(y => y !== t) : [...x.themes, t] }))
  const toggleSrc = (id: string) => setP(x => ({ ...x, sources: x.sources.includes(id) ? x.sources.filter(y => y !== id) : [...x.sources, id] }))
  const row = (key: string, label: string, on: boolean, onClick: () => void) => (
    <button key={key} type="button" role="checkbox" aria-checked={on} onClick={onClick} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', textAlign: 'left' }}>
      <span style={{ flex: 1 }}>{label}</span><CheckBox on={on} />
    </button>
  )
  return (
    <SheetFrame title="Filtrer les actus" footer={
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="button" onClick={() => setP({ themes: [], sources: DEFAULT_SOURCES })} style={{ height: 44, padding: '0 16px', fontWeight: 600, color: 'var(--ink2)' }}>Réinitialiser</button>
        <Btn style={{ flex: 1 }} onClick={() => onApply(p)}>Afficher les résultats</Btn>
      </div>
    }>
      <div style={{ paddingBottom: 22 }}>
        <h3 style={{ fontSize: 17, fontWeight: 700 }}>Thèmes</h3>
        <div style={{ marginTop: 10 }}>
          {row('all', 'Tous les thèmes', p.themes.length === 0, () => setP(x => ({ ...x, themes: [] })))}
          {choices.map(t => row(t, t, p.themes.includes(t), () => toggleTheme(t)))}
        </div>
      </div>
      <div style={{ padding: '22px 0', borderTop: '1px solid var(--line)' }}>
        <h3 style={{ fontSize: 17, fontWeight: 700 }}>Sources</h3>
        {SOURCES.map((s, i) => (
          <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '1px solid var(--line)' : undefined, marginTop: i ? 0 : 10 }}>
            <span className="title" style={{ width: 40, height: 40, borderRadius: 999, background: s.color, color: '#fff', display: 'grid', placeItems: 'center', flex: 'none', fontSize: 18 }}>{s.letter}</span>
            <span style={{ flex: 1 }}><b style={{ display: 'block', fontWeight: 600, fontSize: 15 }}>{s.name}</b><span style={{ fontSize: 13, color: 'var(--muted)' }}>{s.sub}</span></span>
            <Switch label={s.name} on={p.sources.includes(s.id)} onChange={() => toggleSrc(s.id)} />
          </div>
        ))}
      </div>
    </SheetFrame>
  )
}

function Actus({ tick, onDone }: { tick: number; onDone: () => void }) {
  const nav = useNav()
  const [count, setCount] = useState(NEWS_PAGE)
  const [refreshing, setRefreshing] = useState(false)
  const [list, setList] = useState<Article[] | null | 'offline'>(memNews?.list ?? null)
  const [prefs, setPrefs] = useState<NewsPrefs | null>(null)
  const load = useCallback(async (force = false) => {
    setPrefs(await getNewsPrefs()); await loadFullArticles()
    if (!force && memNews && Date.now() - memNews.at < FRESH_MS) return setList(memNews.list)
    if (!memNews) { const c = await cachedNews(); if (c?.length) setList(c) }
    try { const l = await fetchNews(); memNews = { list: l, at: Date.now() }; setList(l) }
    catch { const c = await cachedNews(); setList(c?.length ? c : 'offline') }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!tick) return
    const before = new Set((memNews?.list ?? []).map(a => a.id))
    const at = memNews?.at
    setRefreshing(true)
    Promise.all([load(true), new Promise(r => setTimeout(r, 700))]).finally(() => {
      setRefreshing(false); setCount(NEWS_PAGE); onDone()
      if (!memNews || memNews.at === at) { nav.toast('Les actus n’ont pas pu être actualisées. Vérifie ta connexion.'); return }
      const n = memNews.list.filter(a => !before.has(a.id)).length
      nav.toast(n && before.size ? `${n} nouvel${n > 1 ? 's' : ''} article${n > 1 ? 's' : ''}.` : 'Les actus sont à jour.')
    })
  }, [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const apply = async (p: NewsPrefs) => {
    const changed = !prefs || p.sources.some(s => !prefs.sources.includes(s)) || p.themes.join() !== prefs.themes.join()
    await saveNewsPrefs(p); setPrefs(p); nav.closeSheet()
    if (changed) { memNews = null; setList(null); load(true) }
  }
  const openFilter = () => prefs && nav.openSheet(<FilterActus prefs={prefs} choices={ALL_THEMES} onApply={apply} />)
  if (list === null || !prefs || refreshing) return <NewsSkeleton filter={ghost('Filtrer', openFilter)} />
  if (list === 'offline') return <Empty icon={<WifiOff size={32} />} title="Pas de connexion" text="Les articles arrivent dès que tu es de nouveau en ligne. Tes cartes, elles, marchent sans internet."
    cta={<Btn kind="secondary" icon={RotateCw} onClick={() => { setList(null); load(true) }}>Réessayer</Btn>} />
  const shown = list.filter(a => prefs.sources.includes(a.source) && (prefs.themes.length === 0 || a.themes.some(t => prefs.themes.includes(t))))
  const filter = ghost('Filtrer', openFilter)
  const today = shown.filter(a => sinceTwoAm(a.date)).length
  if (!shown.length) return <>
    <BarRow left="0 article" right={filter} />
    <Empty icon={<Newspaper size={32} />} title="Aucun article pour ces filtres" text="Essaie d’autres thèmes, ou réactive une source."
      cta={<Btn kind="secondary" onClick={() => apply({ themes: [], sources: DEFAULT_SOURCES })}>Réinitialiser les filtres</Btn>} />
  </>
  return <>
    <BarRow left={`${today} article${today > 1 ? 's' : ''} aujourd’hui`} right={filter} />
    {shown.slice(0, count).map((a, i) => <ArticleCard key={a.id} a={a} mt={i ? 16 : 0} />)}
    {shown.length > count && <MoreBtn label="Voir plus d’articles" onClick={() => setCount(c => c + NEWS_PAGE)} />}
  </>
}

type Full = { image: string; blocks: { text: string; h: boolean }[] }
const fullCache = new Map<string, Full>()

// The full article, read from the source's page by Gaston's server (like Safari's Reader view)
export function ArticlePage({ a }: { a: Article }) {
  const nav = useNav()
  const s = srcOf(a.source)
  // full-text feeds already brought the whole article
  const [full, setFull] = useState<Full | null | 'failed'>(a.body ? { image: '', blocks: a.body } : fullCache.get(a.link) ?? null)
  useEffect(() => {
    if (a.body || fullCache.has(a.link) || !a.link) { if (!a.link && !a.body) setFull('failed'); return }
    fetch(`/api/article?url=${encodeURIComponent(a.link)}`).then(r => (r.ok ? r.json() : Promise.reject()))
      .then((f: Full) => {
        if (!f.blocks.length) return setFull('failed')
        fullCache.set(a.link, f); setFull(f)
        if (f.blocks.reduce((n, b) => n + b.text.length, 0) > 1500) markFull(a.link)
      })
      .catch(() => setFull('failed'))
  }, [a.link, a.body])
  const words = full && full !== 'failed' ? full.blocks.reduce((n, b) => n + b.text.split(/\s+/).length, 0) : (a.title + ' ' + a.summary).split(/\s+/).length
  const image = (full && full !== 'failed' && full.image) || a.image
  return (
    <main className="page">
      <SubHeader title={s.name} onBack={nav.pop} />
      {a.themes[0] && <div style={{ display: 'flex', gap: 6, margin: '8px 0 20px' }}><Tag>{a.themes[0]}</Tag></div>}
      <PressText text={a.title} heading className="h1" style={{ fontSize: 21, lineHeight: 1.25, whiteSpace: 'normal' }} />
      <p className="muted" style={{ fontSize: 15, marginTop: 12, paddingBottom: 20, borderBottom: '1px solid var(--line)' }}>{ago(a.date) === 'hier' ? 'Hier' : `Il y a ${ago(a.date)}`} · {Math.max(1, Math.round(words / 180))} min de lecture</p>
      {image && <img src={image} alt="" style={{ width: '100%', borderRadius: 18, marginTop: 24, aspectRatio: '16/10', objectFit: 'cover', background: 'var(--grey)' }} />}
      {full === null && [100, 92, 96, 60].map((w, i) => <div key={i} className="pulse" style={{ height: 14, width: `${w}%`, background: '#E3E8F4', borderRadius: 8, marginTop: i ? 12 : 28 }} />)}
      {full && full !== 'failed' && full.blocks.map((b, i) => b.h
        ? <h2 key={i} className="h2" style={{ marginTop: 28 }}>{b.text}</h2>
        : <PressText key={i} text={b.text} style={{ marginTop: i ? 16 : 24 }} />)}
      {full === 'failed' && <>
        <PressText text={a.summary || a.title} style={{ marginTop: 24 }} />
        <p className="muted" style={{ fontSize: 14, marginTop: 16 }}>Le texte complet n’a pas pu être chargé ici.</p>
      </>}
      {a.link && <a href={a.link} target="_blank" rel="noreferrer" className="btn secondary" style={{ marginTop: 28, textDecoration: 'none' }}><ExternalLink size={20} />{full && full !== 'failed' ? `Voir sur ${s.name}` : `Lire la suite sur ${s.name}`}</a>}
    </main>
  )
}
