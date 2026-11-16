import { db, getSettings } from './db'
import { TOPICS, feedUrl } from '../worker/feeds'

// Actus: French news from public RSS feeds, fetched through Gaston's small server (worker/index.ts).
export interface Source { id: string; name: string; sub: string; letter: string; color: string; level: string }
export const SOURCES: Source[] = [
  { id: 'unjour', name: '1jour1actu', sub: 'L’actu expliquée simplement', letter: '1', color: '#1A8AA6', level: 'A2' },
  { id: 'franceinfo', name: 'franceinfo', sub: 'Actualité', letter: 'F', color: '#E5484D', level: 'B1' },
  { id: 'vingtminutes', name: '20 Minutes', sub: 'Actualité', letter: '2', color: '#141A33', level: 'B1' },
  { id: 'rfi', name: 'RFI', sub: 'Actualité du monde', letter: 'R', color: '#C2408E', level: 'B1' },
  { id: 'lemonde', name: 'Le Monde', sub: 'Actualité', letter: 'M', color: '#4A5375', level: 'B2' },
]

// Topics come from the news sites' own sections (worker/feeds.ts)
export const ALL_THEMES = Object.keys(TOPICS)
// onboarding themes that have a matching section
const ALIASES: Record<string, string> = { Littérature: 'Livres', Écologie: 'Planète', Nature: 'Planète', Actualité: 'Monde' }
// with no topic chosen: the front pages, plus a mix so it isn't all politics
const MIX = ['Sport', 'Culture', 'Cinéma', 'Musique', 'Tech', 'Science', 'Santé', 'Planète']
const PER_FEED = 12

export interface Article { id: string; source: string; title: string; summary: string; link: string; date: string; image?: string; themes: string[] }

const strip = (html: string) => {
  const d = new DOMParser().parseFromString(html, 'text/html')
  return (d.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

async function fetchSource(s: Source, topic?: string): Promise<Article[]> {
  const r = await fetch(`/api/rss?src=${s.id}${topic ? `&topic=${encodeURIComponent(topic)}` : ''}`)
  if (!r.ok) throw new Error(s.id)
  const xml = new DOMParser().parseFromString(await r.text(), 'application/xml')
  return [...xml.querySelectorAll('item')].slice(0, PER_FEED).map(it => {
    const get = (sel: string) => it.querySelector(sel)?.textContent?.trim() ?? ''
    const title = strip(get('title'))
    const summary = strip(get('description')).slice(0, 600)
    const media = it.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('url') || it.getElementsByTagNameNS('*', 'thumbnail')[0]?.getAttribute('url')
    const encl = it.querySelector('enclosure[type^="image"]')?.getAttribute('url')
    const link = get('link')
    return { id: link || title, source: s.id, title, summary, link, date: new Date(get('pubDate') || Date.now()).toISOString(), image: media || encl || undefined, themes: topic ? [topic] : [] }
  }).filter(a => a.title)
}

export interface NewsPrefs { sources: string[]; themes: string[] } // empty themes = all themes
export async function getNewsPrefs(): Promise<NewsPrefs> {
  return { sources: SOURCES.filter(s => s.id !== 'lemonde').map(s => s.id), themes: [], ...((await db.kv.get('news'))?.value as Partial<NewsPrefs> | undefined) }
}
export const saveNewsPrefs = (p: NewsPrefs) => db.kv.put({ key: 'news', value: p })

// What to fetch: the chosen topics, or else the front pages plus his favourite topics (or a varied mix)
export async function topicsToFetch(prefs: NewsPrefs) {
  if (prefs.themes.length) return prefs.themes
  const likes = (await getSettings()).themes.map(t => ALIASES[t] ?? t).filter(t => ALL_THEMES.includes(t) && t !== 'Politique' && t !== 'Monde')
  return [...new Set(likes.length >= 3 ? likes : [...likes, ...MIX])]
}

export async function fetchNews(): Promise<Article[]> {
  const prefs = await getNewsPrefs()
  const topics = await topicsToFetch(prefs)
  const sources = SOURCES.filter(s => prefs.sources.includes(s.id))
  const jobs = [
    ...(prefs.themes.length ? [] : sources.map(s => fetchSource(s))),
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
