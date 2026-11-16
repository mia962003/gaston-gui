import { db, getSettings } from './db'
import { SOURCE_DEFS, TOPICS, feedUrl, type SourceDef } from '../worker/feeds'

// Actus: French news from public feeds, fetched through Gaston's small server (worker/index.ts).
export type Source = SourceDef
export const SOURCES: Source[] = SOURCE_DEFS
const DEFAULT_ON = SOURCES.filter(s => s.on).map(s => s.id)

// Topics come from the news sites' own sections (worker/feeds.ts)
export const ALL_THEMES = Object.keys(TOPICS)
// onboarding themes that have a matching section
const ALIASES: Record<string, string> = { Littérature: 'Livres', Écologie: 'Planète', Nature: 'Planète', Actualité: 'Monde' }
// with no topic chosen: the front pages, plus a mix so it isn't all politics
const MIX = ['Culture', 'Cinéma', 'Musique', 'Tech', 'Science', 'Santé', 'Planète']
const PER_FEED = 12

export interface Article { id: string; source: string; title: string; summary: string; link: string; date: string; image?: string; themes: string[]; body?: { text: string; h: boolean }[] }

const strip = (html: string) => {
  const d = new DOMParser().parseFromString(html, 'text/html')
  return (d.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

// A feed that carries the whole article: keep its paragraphs, so it opens complete with no trip to the site
function bodyOf(html: string) {
  if (html.length < 1500) return undefined
  const d = new DOMParser().parseFromString(html, 'text/html')
  const blocks = [...d.body.querySelectorAll('p, h2, h3')]
    .map(el => ({ text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(), h: el.tagName !== 'P' }))
    .filter(b => b.h ? b.text.length > 3 : b.text.length >= 30)
  return blocks.reduce((n, b) => n + b.text.length, 0) > 1200 ? blocks.slice(0, 80) : undefined
}

async function fetchSource(s: Source, topic?: string): Promise<Article[]> {
  const r = await fetch(`/api/rss?src=${s.id}${topic ? `&topic=${encodeURIComponent(topic)}` : ''}`)
  if (!r.ok) throw new Error(s.id)
  const xml = new DOMParser().parseFromString(await r.text(), 'application/xml')
  const tags = topic ? [topic] : s.topic ? [s.topic] : []
  // RSS (<item>) or Atom (<entry>)
  const items = [...xml.querySelectorAll('item')]
  const entries = items.length ? items : [...xml.getElementsByTagNameNS('*', 'entry')]
  return entries.slice(0, PER_FEED).map(it => {
    const get = (sel: string) => it.getElementsByTagName(sel)[0]?.textContent?.trim() ?? ''
    const full = it.getElementsByTagNameNS('*', 'encoded')[0]?.textContent ?? (items.length ? '' : get('content'))
    const title = strip(get('title'))
    const summary = strip(get('description') || get('summary') || full).slice(0, 600)
    const media = it.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('url') || it.getElementsByTagNameNS('*', 'thumbnail')[0]?.getAttribute('url')
    const encl = it.querySelector('enclosure[type^="image"]')?.getAttribute('url')
    const link = get('link') || it.querySelector('link[rel="alternate"], link')?.getAttribute('href') || ''
    const date = get('pubDate') || get('published') || get('updated') || get('dc:date')
    return { id: link || title, source: s.id, title, summary, link, date: new Date(date || Date.now()).toISOString(), image: media || encl || undefined, themes: tags, body: bodyOf(full) }
  }).filter(a => a.title)
}

export interface NewsPrefs { sources: string[]; themes: string[]; known?: string[] } // empty themes = all themes
export const DEFAULT_SOURCES = DEFAULT_ON
// sources added to Gaston later are switched on for him too (unless they're off by default)
export async function getNewsPrefs(): Promise<NewsPrefs> {
  const saved = (await db.kv.get('news'))?.value as NewsPrefs | undefined
  if (!saved) return { sources: DEFAULT_ON, themes: [] }
  const known = saved.known ?? ['unjour', 'franceinfo', 'vingtminutes', 'rfi', 'lemonde']
  const added = DEFAULT_ON.filter(id => !known.includes(id))
  return { ...saved, sources: [...saved.sources.filter(id => SOURCES.some(s => s.id === id)), ...added] }
}
export const saveNewsPrefs = (p: NewsPrefs) => db.kv.put({ key: 'news', value: { ...p, known: SOURCES.map(s => s.id) } })

// What to fetch: the chosen topics, or else the front pages plus his favourite topics (or a varied mix)
export async function topicsToFetch(prefs: NewsPrefs) {
  if (prefs.themes.length) return prefs.themes
  const likes = (await getSettings()).themes.map(t => ALIASES[t] ?? t).filter(t => ALL_THEMES.includes(t) && t !== 'Politique' && t !== 'Monde' && t !== 'Sport' && t !== 'Foot')
  return [...new Set(likes.length >= 3 ? likes : [...likes, ...MIX])]
}

export async function fetchNews(): Promise<Article[]> {
  const prefs = await getNewsPrefs()
  const topics = await topicsToFetch(prefs)
  const sources = SOURCES.filter(s => prefs.sources.includes(s.id))
  const jobs = [
    ...sources.filter(s => !prefs.themes.length || (s.topic && prefs.themes.includes(s.topic))).map(s => fetchSource(s)),
    ...sources.flatMap(s => topics.filter(t => feedUrl(s.id, t)).map(t => fetchSource(s, t))),
  ]
  const lists = await Promise.allSettled(jobs)
  if (lists.every(r => r.status === 'rejected')) throw new Error('offline')
  // the same article can come from the front page and a section: keep one, with its topic
  const byLink = new Map<string, Article>()
  for (const a of lists.flatMap(r => (r.status === 'fulfilled' ? r.value : []))) {
    const prev = byLink.get(a.id)
    byLink.set(a.id, prev ? { ...prev, themes: [...new Set([...prev.themes, ...a.themes])] } : a)
  }
  const recent = [...byLink.values()].filter(a => Date.now() - new Date(a.date).getTime() < 3 * 86400_000)
  const sorted = recent.sort((a, b) => b.date.localeCompare(a.date))
  await db.kv.put({ key: 'newsCache', value: sorted })
  return sorted
}
export async function cachedNews(): Promise<Article[] | null> {
  return ((await db.kv.get('newsCache'))?.value as Article[] | undefined) ?? null
}

// Articles known to open complete: full-text feeds, plus any article that came back whole once
const FULL = new Set<string>()
let fullLoaded = false
export async function loadFullArticles() {
  if (fullLoaded) return
  fullLoaded = true
  for (const l of ((await db.kv.get('fullArticles'))?.value as string[] | undefined) ?? []) FULL.add(l)
}
export const isFull = (a: Article) => !!a.body || FULL.has(a.link)
export async function markFull(link: string) {
  if (FULL.has(link)) return
  FULL.add(link)
  await db.kv.put({ key: 'fullArticles', value: [...FULL].slice(-400) })
}
